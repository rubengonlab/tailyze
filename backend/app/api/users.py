from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List

from ..schemas.users import UserCreate, UserResponse
from ..core.database import get_db
from ..models.users import AllowedUser
from .deps import require_owner, get_current_user

router = APIRouter(prefix="/api/users", tags=["Users"])


@router.get("/", response_model=List[UserResponse])
async def list_whitelisted_users(db: AsyncSession = Depends(get_db), current_user: dict = Depends(get_current_user)):
    """
    Returns the list of all allowed users (whitelist).

    **Authentication required:** Yes
    **Required role:** Any authenticated user
    """
    result = await db.execute(select(AllowedUser))
    users = result.scalars().all()
    return users


@router.post("/", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def add_user_to_whitelist(user: UserCreate, db: AsyncSession = Depends(get_db), current_user: dict = Depends(require_owner)):
    """
    Adds a new email to the allowed users whitelist.

    **Authentication required:** Yes
    **Required role:** Owner (system owner)
    """
    # Check if the user already exists
    result = await db.execute(select(AllowedUser).where(AllowedUser.email == user.email))
    existing_user = result.scalars().first()

    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="El usuario ya está en la whitelist"
        )

    if user.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"No se puede añadir o modificar el owner. Se crea durante el proceso de instalación"
        )


    new_user = AllowedUser(email=user.email, role=user.role)
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)
    return new_user


@router.put("/{email}", response_model=UserResponse)
async def update_user_in_whitelist(email: str, user_data: UserCreate, db: AsyncSession = Depends(get_db), current_user: dict = Depends(require_owner)):
    """
    Updates the role of a user in the whitelist.

    **Authentication required:** Yes
    **Required role:** Owner (system owner)
    """
    # Find the user
    result = await db.execute(select(AllowedUser).where(AllowedUser.email == email))
    user = result.scalars().first()

    # Check if it exists
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuario no encontrado en la whitelist"
        )

    # THE OWNER CANNOT BE MODIFIED
    if user.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operación denegada: No se puede modificar al propietario (owner) del sistema."
        )

    # ANOTHER USER CANNOT BE PROMOTED TO OWNER
    if user_data.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="No se puede asignar el rol de owner. El owner se crea durante el proceso de instalación."
        )

    # Update the role
    user.role = user_data.role
    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/{email}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_user_from_whitelist(email: str, db: AsyncSession = Depends(get_db), current_user: dict = Depends(require_owner)):
    """
    Removes a user from the whitelist by email, protecting the Owner.

    **Authentication required:** Yes
    **Required role:** Owner (system owner)
    """
    # Find the user
    result = await db.execute(select(AllowedUser).where(AllowedUser.email == email))
    user = result.scalars().first()

    # Check if it exists
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuario no encontrado en la whitelist"
        )

    # THE OWNER CANNOT BE DELETED
    if user.role == "owner":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Operación denegada: No se puede eliminar al propietario (owner) del sistema."
        )

    await db.delete(user)
    await db.commit()
    return None