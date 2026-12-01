
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Crop, Bid, Notification
from app.schemas import BidCreate, BidResponse, BidStatusUpdate
from app.security import get_user_id_from_token


router = APIRouter(prefix="/bids", tags=["Buyer Bidding"])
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
        raise HTTPException(status_code=401, detail="Invalid or expired session.")

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(status_code=401, detail="Account not found.")

    return user


# BUYER: PLACE A BID
@router.post("/", response_model=BidResponse, status_code=status.HTTP_201_CREATED)
def create_bid(
    payload: BidCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can place bids.")

    crop = db.query(Crop).filter(
        Crop.id == payload.crop_id,
        Crop.status == "active"
    ).first()

    if not crop:
        raise HTTPException(status_code=404, detail="Crop listing not found or unavailable.")

    if crop.farmer_id == user.id:
        raise HTTPException(status_code=403, detail="You cannot bid on your own crop.")

    if payload.quantity_kg > crop.quantity_kg:
        raise HTTPException(
            status_code=400,
            detail=f"Only {crop.quantity_kg} kg is available."
        )

    bid = Bid(
        crop_id=crop.id,
        buyer_id=user.id,
        farmer_id=crop.farmer_id,
        offered_price_per_kg=payload.offered_price_per_kg,
        quantity_kg=payload.quantity_kg,
        message=payload.message,
    )

    db.add(bid)
    db.flush()

    notification = Notification(
        recipient_id=crop.farmer_id,
        title="New Buyer Bid",
        message=(
            f"{user.full_name} placed a bid for {payload.quantity_kg} kg "
            f"of {crop.crop_name} at ₹{payload.offered_price_per_kg}/kg."
        ),
        notification_type="new_bid",
        related_bid_id=bid.id,
        related_crop_id=crop.id,
    )

    db.add(notification)
    db.commit()
    db.refresh(bid)

    return bid


# BUYER: VIEW OWN BIDS
@router.get("/my", response_model=list[BidResponse])
def get_my_bids(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "buyer":
        raise HTTPException(status_code=403, detail="Only buyers can view their bids.")

    return db.query(Bid).filter(
        Bid.buyer_id == user.id
    ).order_by(Bid.created_at.desc()).all()


# FARMER: VIEW RECEIVED BIDS
@router.get("/received", response_model=list[BidResponse])
def get_received_bids(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can view received bids.")

    return db.query(Bid).filter(
        Bid.farmer_id == user.id
    ).order_by(Bid.created_at.desc()).all()


# FARMER: ACCEPT OR REJECT A BID
@router.patch("/{bid_id}/status", response_model=BidResponse)
def update_bid_status(
    bid_id: int,
    payload: BidStatusUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "farmer":
        raise HTTPException(status_code=403, detail="Only farmers can update bid status.")

    bid = db.query(Bid).filter(
        Bid.id == bid_id,
        Bid.farmer_id == user.id
    ).first()

    if not bid:
        raise HTTPException(status_code=404, detail="Bid not found.")

    if bid.status != "pending":
        raise HTTPException(status_code=400, detail="This bid has already been processed.")

    if payload.status not in ["accepted", "rejected"]:
        raise HTTPException(status_code=400, detail="Status must be accepted or rejected.")

    crop = db.query(Crop).filter(Crop.id == bid.crop_id).first()

    if not crop or crop.status != "active":
        raise HTTPException(status_code=400, detail="This crop is no longer available.")

    if payload.status == "accepted":
        if bid.quantity_kg > crop.quantity_kg:
            raise HTTPException(status_code=400, detail="Not enough crop quantity is available.")

        crop.quantity_kg -= bid.quantity_kg

        if crop.quantity_kg == 0:
            crop.status = "sold"

        other_bids = db.query(Bid).filter(
            Bid.crop_id == crop.id,
            Bid.id != bid.id,
            Bid.status == "pending"
        ).all()

        for other_bid in other_bids:
            other_bid.status = "rejected"

            db.add(Notification(
                recipient_id=other_bid.buyer_id,
                title="Bid Rejected",
                message=f"Your bid for {crop.crop_name} was rejected because another bid was accepted.",
                notification_type="bid_rejected",
                related_bid_id=other_bid.id,
                related_crop_id=crop.id,
            ))

    bid.status = payload.status

    if payload.status == "accepted":
        title = "Bid Accepted"
        message = (
            f"Your bid for {bid.quantity_kg} kg of {crop.crop_name} "
            f"at ₹{bid.offered_price_per_kg}/kg has been accepted."
        )
        notification_type = "bid_accepted"
    else:
        title = "Bid Rejected"
        message = f"Your bid for {crop.crop_name} has been rejected by the farmer."
        notification_type = "bid_rejected"

    db.add(Notification(
        recipient_id=bid.buyer_id,
        title=title,
        message=message,
        notification_type=notification_type,
        related_bid_id=bid.id,
        related_crop_id=crop.id,
    ))

    db.commit()
    db.refresh(bid)

    return bid
