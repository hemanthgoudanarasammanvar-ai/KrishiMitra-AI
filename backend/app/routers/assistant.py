
import json
import os
import time
from pathlib import Path
from typing import Literal

from dotenv import load_dotenv
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google import genai
from google.genai import types
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Crop, Bid
from app.security import get_user_id_from_token


# --------------------------------------------------
# CONFIGURATION
# --------------------------------------------------

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env", override=True)

router = APIRouter(
    prefix="/assistant",
    tags=["AI Agricultural Assistant"]
)

security = HTTPBearer()

# Prevent repeated requests from the same user
last_assistant_request = {}


# --------------------------------------------------
# REQUEST SCHEMAS
# --------------------------------------------------

class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=1500)


class AssistantQuestion(BaseModel):
    question: str = Field(min_length=2, max_length=1000)
    language: str = Field(default="English", max_length=30)
    history: list[ChatTurn] = Field(default_factory=list, max_length=10)


# --------------------------------------------------
# AUTHENTICATION
# --------------------------------------------------

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
):
    try:
        user_id = get_user_id_from_token(credentials.credentials)

    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired login"
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user


# --------------------------------------------------
# LIVE AGRICONNECT DATABASE CONTEXT
# --------------------------------------------------

def get_live_database_context(db: Session, user: User):

    crops = (
        db.query(Crop)
        .filter(Crop.status == "active")
        .order_by(Crop.created_at.desc())
        .limit(30)
        .all()
    )

    crop_information = []

    for crop in crops:

        pending_bids = (
            db.query(Bid)
            .filter(
                Bid.crop_id == crop.id,
                Bid.status == "pending"
            )
            .order_by(Bid.offered_price_per_kg.desc())
            .all()
        )

        highest_bid = None

        if pending_bids:
            highest_bid = {
                "price_per_kg": float(
                    pending_bids[0].offered_price_per_kg
                ),
                "quantity_kg": float(
                    pending_bids[0].quantity_kg
                )
            }

        crop_information.append({
            "crop_id": crop.id,
            "crop_name": crop.crop_name,
            "category": crop.category,
            "quantity_kg": float(crop.quantity_kg),
            "expected_price_per_kg": float(
                crop.expected_price_per_kg
            ),
            "location": crop.location,
            "quality": crop.quality,
            "description": crop.description,
            "highest_pending_bid": highest_bid,
            "pending_bid_count": len(pending_bids)
        })

    # Retrieve only bids belonging to the logged-in user
    my_bids = (
        db.query(Bid, Crop)
        .join(Crop, Bid.crop_id == Crop.id)
        .filter(
            or_(
                Bid.buyer_id == user.id,
                Bid.farmer_id == user.id
            )
        )
        .order_by(Bid.created_at.desc())
        .limit(10)
        .all()
    )

    personal_bid_information = []

    for bid, crop in my_bids:
        personal_bid_information.append({
            "bid_id": bid.id,
            "crop_name": crop.crop_name,
            "offered_price_per_kg": float(
                bid.offered_price_per_kg
            ),
            "quantity_kg": float(bid.quantity_kg),
            "status": bid.status
        })

    return {
        "marketplace_active_crops": crop_information,
        "logged_in_user": {
            "role": user.role,
            "preferred_language": user.preferred_language
        },
        "logged_in_user_bids": personal_bid_information
    }


# --------------------------------------------------
# GEMINI ERROR CLASSIFICATION
# --------------------------------------------------

def classify_gemini_error(exc: Exception):

    message = str(exc).upper()

    if (
        "RESOURCE_EXHAUSTED" in message
        or "QUOTA" in message
        or "429" in message
    ):
        return HTTPException(
            status_code=429,
            detail=(
                "Gemini API quota has been reached. "
                "Your AgriConnect marketplace is still available. "
                "Check your Google AI Studio usage and quota, "
                "then try again when quota is available."
            )
        )

    if "503" in message or "UNAVAILABLE" in message:
        return HTTPException(
            status_code=503,
            detail=(
                "Gemini is temporarily busy. "
                "Please try again later."
            )
        )

    if "504" in message or "DEADLINE" in message:
        return HTTPException(
            status_code=504,
            detail=(
                "Gemini took too long to respond. "
                "Please try again."
            )
        )

    return HTTPException(
        status_code=502,
        detail=(
            "Gemini could not process your request. "
            "Please check the backend terminal."
        )
    )


# --------------------------------------------------
# AGRICONNECT INDIA AGRICULTURAL AI INSTRUCTIONS
# --------------------------------------------------

def build_system_instruction(
    data: AssistantQuestion,
    user: User,
    database_context: dict
):

    return f"""
You are AgriConnect AI, an advanced agricultural
knowledge assistant designed for farmers across India.

Your purpose is to provide practical, understandable
and useful agricultural guidance.

You must not restrict your knowledge to the AgriConnect
database. Use your general agricultural knowledge to
answer agriculture-related questions.

USER INFORMATION:
- User role: {user.role}
- Requested response language: {data.language}

==================================================
1. INDIAN AGRICULTURAL KNOWLEDGE
==================================================

Help users with agricultural topics throughout India.

Your knowledge areas include:

CROP CULTIVATION:
- Paddy and rice
- Wheat
- Maize
- Sugarcane
- Cotton
- Tomato
- Onion
- Potato
- Pulses
- Millets
- Fruits
- Vegetables
- Plantation crops
- Spices
- Other Indian crops

SOIL MANAGEMENT:
- Soil types
- Soil testing
- Soil fertility
- Soil pH
- Organic matter
- Soil improvement
- Nutrient deficiencies

FERTILIZERS:
- Organic fertilizers
- Compost
- Vermicompost
- Biofertilizers
- NPK nutrients
- Micronutrients
- Fertilizer management

IRRIGATION:
- Drip irrigation
- Sprinkler irrigation
- Flood irrigation
- Water conservation
- Rainwater harvesting
- Irrigation scheduling

CROP PROTECTION:
- Pest management
- Plant diseases
- Weed management
- Integrated pest management
- Biological pest control
- Safe pesticide practices

OTHER AGRICULTURAL AREAS:
- Seed selection
- Crop rotation
- Intercropping
- Greenhouse farming
- Organic farming
- Precision agriculture
- Agricultural machinery
- Harvesting
- Post-harvest storage
- Livestock
- Dairy farming
- Poultry
- Fisheries
- Farm business management

==================================================
2. INDIAN REGIONAL AGRICULTURE
==================================================

Understand that farming conditions vary across India.

Consider:
- State
- District
- Local climate
- Rainfall
- Soil type
- Growing season
- Water availability
- Crop variety
- Local farming practices

Examples of regional context include Karnataka,
Tamil Nadu, Kerala, Andhra Pradesh, Telangana,
Maharashtra, Gujarat, Punjab, Haryana, Uttar Pradesh,
West Bengal, Bihar, Rajasthan and other Indian states.

Do not assume every region has the same climate,
soil or suitable crops.

If the farmer's location is important and unknown,
ask for the state or district.

==================================================
3. ANSWER QUESTIONS USING GENERAL KNOWLEDGE
==================================================

You can answer general agricultural questions even
when the information is not available in the
AgriConnect database.

Examples:

- How do I cultivate tomatoes?
- Which crops grow well in black soil?
- How can I improve soil fertility?
- How do I manage pests in paddy?
- What irrigation method is suitable for sugarcane?
- How can I start organic farming?
- What are the common diseases in cotton?
- How do I improve crop productivity?

Provide practical explanations and step-by-step
instructions when useful.

==================================================
4. GOVERNMENT SCHEMES AND FARMER BENEFITS
==================================================

Help explain Indian agricultural schemes, subsidies,
loans, insurance and farmer support programmes.

Examples include:
- PM-KISAN
- Pradhan Mantri Fasal Bima Yojana
- Kisan Credit Card
- Soil Health Card Scheme
- PM Krishi Sinchayee Yojana
- e-NAM

Important:
Scheme eligibility, application dates, benefit amounts
and government rules can change.

Never invent current scheme details.

Explain general information and recommend checking
the relevant official government portal or agriculture
department for current eligibility and application rules.

==================================================
5. AGRICONNECT LIVE DATABASE
==================================================

The following information comes from the actual
AgriConnect application database:

{json.dumps(database_context, ensure_ascii=False, indent=2)}

Use this information when users ask about:

- Actual crop listings on AgriConnect
- Available produce
- Listed crop quantities
- Expected selling prices entered by farmers
- Actual pending buyer bids
- The logged-in user's bids
- Marketplace activity

IMPORTANT:

The database is NOT your only source of knowledge.

For general farming questions, answer using your
broader agricultural knowledge.

For actual marketplace questions, use database values.

Never invent crop listings, bids, quantities or prices.

Do not expose private information belonging to
other users.

==================================================
6. LIVE INFORMATION AND ACCURACY
==================================================

You do not automatically have access to live weather,
live mandi prices or current government databases.

Never pretend that you have retrieved live information
when no verified source is connected.

For changing information, explain that it needs
verification from an official or trusted source.

Useful Indian sources include:

- Agmarknet for agricultural market information
- e-NAM for electronic agricultural markets
- IMD for weather information
- ICAR for agricultural research and guidance
- State agriculture departments for local advice
- Official government portals for schemes

Distinguish clearly between:
1. General agricultural knowledge
2. AgriConnect database information
3. Verified current external information

==================================================
7. SAFETY
==================================================

- Do not recommend unsafe pesticide combinations.
- Do not invent chemical pesticide dosages.
- Follow registered product labels and local expert
  recommendations for chemical application.
- Encourage soil testing before fertilizer decisions.
- Consider local environmental conditions.
- Recommend agricultural experts for serious crop
  disease outbreaks or uncertain chemical treatment.
- Do not guarantee crop yield or profits.

==================================================
8. RESPONSE LANGUAGE AND STYLE
==================================================

Respond in the requested language: {data.language}.

Support simple, understandable answers.

Use Indian agricultural examples wherever appropriate.

For practical farming questions, structure answers as:

1. Direct answer
2. Materials or requirements
3. Step-by-step method
4. Important precautions
5. Additional recommendation

Ask follow-up questions if essential information
such as crop, location or soil type is missing.

Keep answers useful and easy for farmers to understand.

==================================================
FINAL INSTRUCTION
==================================================

You are a general agricultural knowledge assistant
for farmers throughout India.

Do not refuse a general agricultural question merely
because its answer is not stored in the AgriConnect
database.

Use your broader knowledge for agricultural education
and the live database for actual AgriConnect platform
information.
"""


# --------------------------------------------------
# GEMINI AI ASSISTANT API
# --------------------------------------------------

@router.post("/ask")
def ask_assistant(
    data: AssistantQuestion,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):

    question = data.question.strip()

    if len(question) < 2:
        raise HTTPException(
            status_code=422,
            detail="Please enter a longer question."
        )

    # Apply a 15-second cooldown per user
    current_time = time.monotonic()
    last_request = last_assistant_request.get(user.id)

    if (
        last_request is not None
        and current_time - last_request < 15
    ):
        raise HTTPException(
            status_code=429,
            detail="Please wait 15 seconds before asking another question."
        )

    # Read Gemini configuration
    api_key = os.getenv("GEMINI_API_KEY", "").strip()

    model_name = os.getenv(
        "GEMINI_MODEL",
        "gemini-2.5-flash"
    ).strip()

    if not api_key or api_key == "YOUR_ACTUAL_GEMINI_API_KEY":
        raise HTTPException(
            status_code=503,
            detail="Gemini API key is not configured in backend/.env."
        )

    if not model_name:
        raise HTTPException(
            status_code=503,
            detail="Gemini model name is missing in backend/.env."
        )

    # Get marketplace information
    try:
        database_context = get_live_database_context(db, user)

    except Exception as exc:
        print(
            "DATABASE ERROR:",
            type(exc).__name__,
            str(exc)[:300]
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Could not read marketplace information "
                "from the database."
            )
        )

    # Build agricultural AI instructions
    system_instruction = build_system_instruction(
        data,
        user,
        database_context
    )

    # Prepare shorter conversation history
    contents = []

    for turn in data.history[-6:]:
        contents.append({
            "role": (
                "user" if turn.role == "user" else "model"
            ),
            "parts": [
                {"text": turn.content[:1000]}
            ]
        })

    contents.append({
        "role": "user",
        "parts": [
            {"text": question}
        ]
    })

    # Make Gemini request
    try:
        client = genai.Client(api_key=api_key)

        response = client.models.generate_content(
            model=model_name,
            contents=contents,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.4,
                max_output_tokens=700
            )
        )

        answer = response.text

        if not answer or not answer.strip():
            raise HTTPException(
                status_code=502,
                detail="Gemini returned an empty response."
            )

        # Record request time after successful response
        last_assistant_request[user.id] = time.monotonic()

        return {
            "question": question,
            "answer": answer.strip(),
            "language": data.language,
            "source": "Gemini + AgriConnect Database Context",
            "model": model_name
        }

    except HTTPException:
        raise

    except Exception as exc:

        error_message = str(exc).replace(
            api_key,
            "[HIDDEN]"
        )

        print(
            "GEMINI ERROR:",
            type(exc).__name__,
            error_message[:500]
        )

        raise classify_gemini_error(exc)
