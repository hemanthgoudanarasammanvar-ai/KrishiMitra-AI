
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import Base, engine

from app.routers import (
    auth,
    crops,
    bids,
    notifications,
    assistant,
    recommendations,
)

# Create database tables
Base.metadata.create_all(bind=engine)

# Initialize FastAPI application
app = FastAPI(
    title=settings.app_name,
    version="0.6.0"
)

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        settings.frontend_origin,
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register existing routers
app.include_router(auth.router)
app.include_router(crops.router)
app.include_router(bids.router)
app.include_router(notifications.router)
app.include_router(assistant.router)

# Stage 6: Profit and Market Recommendations
app.include_router(recommendations.router)


# Health Check
@app.get("/health", tags=["System"])
def health():
    return {
        "status": "ok",
        "service": "AgriConnect AI API"
    }
