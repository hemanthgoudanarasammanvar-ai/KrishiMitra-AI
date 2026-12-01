
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import desc

from app.database import get_db
from app.models import Notification
from app.security import get_user_id_from_token

from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

router = APIRouter(prefix="/notifications", tags=["Notifications"])

security = HTTPBearer()


def get_current_user_id(
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    try:
        return get_user_id_from_token(credentials.credentials)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@router.get("/")
def get_notifications(
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id)
):
    notifications = (
        db.query(Notification)
        .filter(Notification.recipient_id == user_id)
        .order_by(desc(Notification.created_at))
        .all()
    )

    return {
        "count": len(notifications),
        "unread_count": sum(not n.is_read for n in notifications),
        "notifications": [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "type": n.notification_type,
                "is_read": n.is_read,
                "related_bid_id": n.related_bid_id,
                "related_crop_id": n.related_crop_id,
                "created_at": n.created_at.isoformat()
            }
            for n in notifications
        ]
    }


@router.patch("/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    db: Session = Depends(get_db),
    user_id: int = Depends(get_current_user_id)
):
    notification = (
        db.query(Notification)
        .filter(
            Notification.id == notification_id,
            Notification.recipient_id == user_id
        )
        .first()
    )

    if not notification:
        raise HTTPException(status_code=404, detail="Notification not found")

    notification.is_read = True
    db.commit()

    return {"message": "Notification marked as read"}
