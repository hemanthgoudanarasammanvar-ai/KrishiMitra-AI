
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, Crop
from app.schemas import CropCreate, CropUpdate, CropResponse
from app.security import get_user_id_from_token

router = APIRouter(prefix="/crops", tags=["Crop Marketplace"])

bearer_scheme = HTTPBearer(auto_error=False)


# =========================
# AUTHENTICATION
# =========================

def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: Session = Depends(get_db),
):
    if credentials is None:
        raise HTTPException(
            status_code=401,
            detail="Please sign in."
        )

    try:
        user_id = get_user_id_from_token(credentials.credentials)
    except ValueError:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired session."
        )

    user = db.query(User).filter(User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Account not found."
        )

    return user


# =========================
# FARMER: CREATE CROP
# =========================

@router.post(
    "/",
    response_model=CropResponse,
    status_code=status.HTTP_201_CREATED
)
def create_crop(
    payload: CropCreate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    if user.role != "farmer":
        raise HTTPException(
            status_code=403,
            detail="Only farmers can publish crops."
        )

    crop = Crop(
        farmer_id=user.id,
        **payload.model_dump()
    )

    db.add(crop)
    db.commit()
    db.refresh(crop)

    return crop


# =========================
# PUBLIC: VIEW ALL CROPS
# =========================

@router.get("/", response_model=list[CropResponse])
def get_crops(db: Session = Depends(get_db)):

    return db.query(Crop).filter(
        Crop.status == "active"
    ).order_by(Crop.created_at.desc()).all()


# =========================
# PUBLIC: VIEW ONE CROP
# =========================

@router.get("/{crop_id}", response_model=CropResponse)
def get_crop(
    crop_id: int,
    db: Session = Depends(get_db)
):
    crop = db.query(Crop).filter(
        Crop.id == crop_id
    ).first()

    if not crop:
        raise HTTPException(
            status_code=404,
            detail="Crop not found."
        )

    return crop


# =========================
# FARMER: UPDATE CROP
# =========================

@router.put("/{crop_id}", response_model=CropResponse)
def update_crop(
    crop_id: int,
    payload: CropUpdate,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    crop = db.query(Crop).filter(
        Crop.id == crop_id,
        Crop.farmer_id == user.id
    ).first()

    if not crop:
        raise HTTPException(
            status_code=404,
            detail="Crop not found or access denied."
        )

    for key, value in payload.model_dump(
        exclude_unset=True
    ).items():
        setattr(crop, key, value)

    db.commit()
    db.refresh(crop)

    return crop


# =========================
# FARMER: DELETE CROP
# =========================

@router.delete("/{crop_id}")
def delete_crop(
    crop_id: int,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    crop = db.query(Crop).filter(
        Crop.id == crop_id,
        Crop.farmer_id == user.id
    ).first()

    if not crop:
        raise HTTPException(
            status_code=404,
            detail="Crop not found or access denied."
        )

    crop.status = "deleted"

    db.commit()

    return {
        "message": "Crop listing deleted successfully."
    }
