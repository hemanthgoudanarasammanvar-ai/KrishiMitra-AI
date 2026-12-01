
from pydantic import BaseModel, Field
from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Crop, Bid
from app.security import get_user_id_from_token

router = APIRouter(prefix="/ai", tags=["Profit & Market Recommendations"])

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(status_code=401, detail="Please sign in.")

    try:
        user_id = get_user_id_from_token(credentials.credentials)
    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session."
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=401, detail="Account not found.")

    return user


class MarketOffer(BaseModel):
    market_name: str = Field(min_length=1, max_length=120)
    price_per_kg: float = Field(gt=0)
    transport_cost: float = Field(default=0, ge=0)
    other_cost: float = Field(default=0, ge=0)


class RecommendationRequest(BaseModel):
    crop_id: int
    quantity_kg: float = Field(gt=0)
    labour_cost: float = Field(default=0, ge=0)
    packaging_cost: float = Field(default=0, ge=0)
    other_cost: float = Field(default=0, ge=0)
    markets: list[MarketOffer] = Field(default_factory=list)


@router.post("/recommend-market")
def recommend_market(
    payload: RecommendationRequest,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "farmer":
        raise HTTPException(
            status_code=403,
            detail="Only farmers can request market recommendations."
        )

    crop = db.query(Crop).filter(
        Crop.id == payload.crop_id,
        Crop.farmer_id == user.id,
        Crop.status == "active"
    ).first()

    if not crop:
        raise HTTPException(
            status_code=404,
            detail="Active crop listing not found."
        )

    if payload.quantity_kg > crop.quantity_kg:
        raise HTTPException(
            status_code=400,
            detail=f"Quantity cannot exceed {crop.quantity_kg} kg."
        )

    options = []

    def add_option(
        name,
        price_per_kg,
        quantity,
        transport_cost,
        other_cost,
        source,
    ):
        revenue = price_per_kg * quantity

        total_cost = (
            payload.labour_cost
            + payload.packaging_cost
            + payload.other_cost
            + transport_cost
            + other_cost
        )

        net_profit = revenue - total_cost

        options.append({
            "market_name": name,
            "source": source,
            "quantity_kg": round(quantity, 2),
            "price_per_kg": round(price_per_kg, 2),
            "revenue": round(revenue, 2),
            "transport_cost": round(transport_cost, 2),
            "labour_cost": round(payload.labour_cost, 2),
            "packaging_cost": round(payload.packaging_cost, 2),
            "other_cost": round(
                payload.other_cost + other_cost, 2
            ),
            "total_cost": round(total_cost, 2),
            "net_profit": round(net_profit, 2),
            "profit_per_kg": round(net_profit / quantity, 2),
        })

    # Farmer-entered market offers
    for market in payload.markets:
        add_option(
            name=market.market_name,
            price_per_kg=market.price_per_kg,
            quantity=payload.quantity_kg,
            transport_cost=market.transport_cost,
            other_cost=market.other_cost,
            source="Farmer-entered market offer",
        )

    # Existing pending buyer bids from AgriConnect AI
    bids = db.query(Bid).filter(
        Bid.crop_id == crop.id,
        Bid.farmer_id == user.id,
        Bid.status == "pending",
        Bid.quantity_kg >= payload.quantity_kg,
    ).all()

    for bid in bids:
        add_option(
            name=f"AgriConnect Buyer Bid #{bid.id}",
            price_per_kg=bid.offered_price_per_kg,
            quantity=payload.quantity_kg,
            transport_cost=0,
            other_cost=0,
            source="Existing buyer bid",
        )

    if not options:
        raise HTTPException(
            status_code=400,
            detail=(
                "No comparable market offers or pending buyer bids "
                "were found. Add at least one market offer."
            )
        )

    options.sort(
        key=lambda item: item["net_profit"],
        reverse=True
    )

    return {
        "crop_id": crop.id,
        "crop_name": crop.crop_name,
        "location": crop.location,
        "quantity_kg": payload.quantity_kg,
        "currency": "INR",
        "recommendation": options[0],
        "all_options": options,
        "message": (
            "Recommendation is based on the highest estimated "
            "net profit. Market prices are supplied offers, "
            "not verified live mandi prices."
        ),
    }
