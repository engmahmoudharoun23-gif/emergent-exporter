from fastapi import FastAPI, APIRouter, HTTPException, Depends, UploadFile, File, Form, Query, Request, WebSocket, WebSocketDisconnect
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from fastapi.responses import StreamingResponse, Response
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import List, Optional
import uuid
from uuid import uuid4
from datetime import datetime, timezone, timedelta
from passlib.context import CryptContext
from jose import JWTError, jwt
import io
from openpyxl import Workbook
from openpyxl.styles import Font, Alignment, PatternFill, Border, Side
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.units import mm
from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph, Spacer, Image as RLImage
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
import base64
from emergentintegrations.llm.chat import LlmChat, UserMessage
from PIL import Image
from io import BytesIO
import time

# Simple in-memory cache for dashboard stats
stats_cache = {}
CACHE_TTL = 10  # ⚡ 10 ثواني فقط لتحديث سريع


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Password hashing
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto", bcrypt__rounds=12)

# JWT settings
SECRET_KEY = os.environ.get('SECRET_KEY', 'your-secret-key-change-in-production')
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 43200  # 30 days

# Security
security = HTTPBearer()

# LLM Integration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

# Create the main app
app = FastAPI()

# WebSocket Connection Manager للدردشة الفورية
class ConnectionManager:
    def __init__(self):
        self.active_connections: dict[str, WebSocket] = {}

    async def connect(self, websocket: WebSocket, user_id: str):
        await websocket.accept()
        self.active_connections[user_id] = websocket

    def disconnect(self, user_id: str):
        if user_id in self.active_connections:
            del self.active_connections[user_id]

    async def send_personal_message(self, message: dict, user_id: str):
        if user_id in self.active_connections:
            try:
                await self.active_connections[user_id].send_json(message)
            except Exception:
                self.disconnect(user_id)

manager = ConnectionManager()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")


# ============= MODELS =============

class User(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    username: str
    email: Optional[EmailStr] = None
    full_name: str
    title: Optional[str] = None  # اللقب مثل "المهندس /"
    profile_picture: Optional[str] = None  # الصورة الشخصية (base64 أو URL)
    role: str = "user"  # admin or user
    governorates: List[str] = []  # قائمة المحافظات المسموح بها (فارغة = كل المحافظات للـ admin)
    projects: List[str] = []  # قائمة المشاريع المخصصة (فارغة = كل المشاريع للـ admin)
    hashed_password: str
    created_by: Optional[str] = None  # ID المستخدم الذي أنشأ هذا الحساب
    can_create_subusers: bool = True  # هل يمكن للمستخدم إنشاء مستخدمين فرعيين
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_active: bool = True


class UserCreate(BaseModel):
    username: str
    email: Optional[EmailStr] = None
    full_name: str
    title: Optional[str] = None  # اللقب مثل "المهندس /"
    password: str
    role: str = "user"
    governorates: List[str] = []
    projects: List[str] = []


class UserLogin(BaseModel):
    username: str
    password: str


class UserResponse(BaseModel):
    id: str
    username: str
    email: Optional[str] = None
    full_name: str
    title: Optional[str] = None
    profile_picture: Optional[str] = None  # الصورة الشخصية (base64 أو URL)
    role: str
    governorates: List[str]
    projects: List[str]
    created_by: Optional[str] = None
    can_create_subusers: bool = True
    is_active: bool
    created_at: datetime


class Token(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse


class ProfileUpdate(BaseModel):
    full_name: Optional[str] = None
    current_password: Optional[str] = None
    new_password: Optional[str] = None


class SupportMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid4()))
    name: str
    email: str
    message: str
    username: Optional[str] = None  # اسم المستخدم إذا كان مسجل دخول
    status: str = "جديدة"  # جديدة، قيد المعالجة، تم الحل
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    resolved_by: Optional[str] = None  # من قام بحل المشكلة
    resolved_at: Optional[datetime] = None


class SupportMessageCreate(BaseModel):
    name: str
    email: str
    message: str


class SupportMessageResponse(BaseModel):
    id: str
    name: str
    email: str
    message: str
    username: Optional[str] = None
    status: str
    created_at: datetime
    resolved_by: Optional[str] = None
    resolved_at: Optional[datetime] = None


class Report(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    report_number: str
    report_date: Optional[datetime] = None
    license_number: str
    report_type: str
    status: str
    governorate: str
    project: str  # المشروع المرتبط بالبلاغ
    depth_meters: float
    diameter_mm: float
    contractor: str
    latitude: Optional[str] = None  # خط العرض
    longitude: Optional[str] = None  # خط الطول
    asphalt_license_issued: bool = False  # هل تم إصدار رخصة الأسفلت
    notes: Optional[str] = None  # ملاحظات على البلاغ
    images: List[str] = []
    created_by: str
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))  # تاريخ استلام البلاغ (قد يكون قديم)
    added_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))  # تاريخ إضافة البلاغ للنظام (فعلياً)
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    closed_at: Optional[datetime] = None
    is_deleted: bool = False
    deleted_at: Optional[datetime] = None
    deleted_by: Optional[str] = None  # من قام بالحذف
    permanently_deleted: bool = False
    permanently_deleted_at: Optional[datetime] = None
    permanently_deleted_by: Optional[str] = None
    review_status: str = "بانتظار المراجعة"  # بانتظار المراجعة / تمت المراجعة
    reviewed_by: Optional[str] = None  # من قام بالمراجعة
    reviewed_at: Optional[datetime] = None  # تاريخ المراجعة


class Message(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sender_id: str
    receiver_id: str
    message: Optional[str] = None
    file_url: Optional[str] = None  # للصور/الصوت
    file_type: Optional[str] = None  # image/audio
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    edited_at: Optional[datetime] = None
    is_edited: bool = False
    is_delivered: bool = False
    is_read: bool = False
    delivered_at: Optional[datetime] = None
    read_at: Optional[datetime] = None


class TeamMember(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    phone: str
    position: str
    project: str
    created_by: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class TeamMemberResponse(BaseModel):
    id: str
    name: str
    phone: str
    position: str
    project: str
    created_by: Optional[str] = None
    created_at: datetime


class Contractor(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    project: str
    created_by: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ContractorCreate(BaseModel):
    name: str
    project: str


class ContractorResponse(BaseModel):
    id: str
    name: str
    project: str
    created_by: Optional[str] = None
    created_at: datetime


class ReportCreate(BaseModel):
    report_number: str
    report_date: Optional[datetime] = None
    license_number: str
    report_type: str
    status: str
    governorate: str
    project: str
    depth_meters: float
    diameter_mm: float
    contractor: str
    latitude: Optional[str] = None
    longitude: Optional[str] = None
    asphalt_license_issued: bool = False
    wfm_closed: bool = False
    notes: Optional[str] = None


class ReportUpdate(BaseModel):
    report_number: Optional[str] = None
    report_date: Optional[datetime] = None
    license_number: Optional[str] = None
    report_type: Optional[str] = None
    status: Optional[str] = None
    governorate: Optional[str] = None
    project: Optional[str] = None
    depth_meters: Optional[float] = None
    diameter_mm: Optional[float] = None
    contractor: Optional[str] = None
    notes: Optional[str] = None


class ReportResponse(BaseModel):
    id: str
    report_number: str
    report_date: Optional[datetime]
    license_number: str
    report_type: str
    status: str
    governorate: str
    project: str
    depth_meters: float
    diameter_mm: float
    contractor: str
    latitude: Optional[str]
    longitude: Optional[str]
    asphalt_license_issued: bool
    wfm_closed: bool = False
    notes: Optional[str] = None
    images: List[str] = []
    created_by: str
    created_by_name: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    closed_at: Optional[datetime]
    is_deleted: bool
    deleted_at: Optional[datetime] = None
    deleted_by: Optional[str] = None
    deleted_by_name: Optional[str] = None
    review_status: str = "بانتظار المراجعة"  # بانتظار المراجعة / تمت المراجعة
    reviewed_by: Optional[str] = None
    reviewed_at: Optional[datetime] = None


class Extract(BaseModel):
    model_config = ConfigDict(extra="ignore")
    
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    project: str
    month: int  # 1-12
    year: int  # 2025, 2026, etc.
    images: List[str] = []
    status: str = "pending"  # pending, approved, rejected
    created_by: str
    created_by_name: Optional[str] = None
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    is_deleted: bool = False


class ExtractResponse(BaseModel):
    id: str
    project: str
    month: int
    year: int
    images: List[str]
    status: str
    created_by: str
    created_by_name: Optional[str]
    created_at: datetime
    updated_at: datetime
    is_deleted: bool


# ============= HELPER FUNCTIONS =============

def verify_password(plain_password, hashed_password):
    # Truncate password to 72 bytes to avoid bcrypt limitation
    if len(plain_password.encode('utf-8')) > 72:
        plain_password = plain_password.encode('utf-8')[:72].decode('utf-8', errors='ignore')
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password):
    # Truncate password to 72 bytes to avoid bcrypt limitation
    if len(password.encode('utf-8')) > 72:
        password = password.encode('utf-8')[:72].decode('utf-8', errors='ignore')
    return pwd_context.hash(password)


def create_access_token(data: dict):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt


def compress_image_data(image_data: str, max_size_mb: float = 3.0) -> str:
    """
    دالة للتوافق مع الكود القديم - ترجع الصورة كما هي
    """
    try:
        return image_data
    except Exception as e:
        print(f"خطأ في ضغط الصورة: {str(e)}")
        return image_data


async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> User:
    try:
        token = credentials.credentials
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid authentication credentials")
    
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if user_doc is None:
        raise HTTPException(status_code=401, detail="User not found")
    
    if isinstance(user_doc.get('created_at'), str):
        user_doc['created_at'] = datetime.fromisoformat(user_doc['created_at'])
    
    # Ensure projects field exists (for backward compatibility)
    if 'projects' not in user_doc:
        user_doc['projects'] = []
    # Ensure governorates field exists (for backward compatibility)
    if 'governorates' not in user_doc:
        user_doc['governorates'] = []
    
    # Handle legacy 'password' field name (should be 'hashed_password')
    if 'password' in user_doc and 'hashed_password' not in user_doc:
        user_doc['hashed_password'] = user_doc.pop('password')
    
    user = User(**user_doc)
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    
    return user


async def get_current_admin_user(current_user: User = Depends(get_current_user)) -> User:
    if current_user.role != "admin":
        raise HTTPException(status_code=403, detail="Not enough permissions")
    return current_user


async def get_all_subordinate_user_ids(user_id: str, include_self: bool = True) -> List[str]:
    """
    الحصول على جميع المستخدمين الفرعيين بشكل هرمي
    
    Args:
        user_id: معرف المستخدم
        include_self: هل نضيف المستخدم نفسه في القائمة
    
    Returns:
        قائمة بمعرفات جميع المستخدمين الفرعيين
    """
    user_ids = [user_id] if include_self else []
    
    # جلب المستخدمين الذين تم إنشاؤهم بواسطة هذا المستخدم
    direct_subordinates = await db.users.find(
        {"created_by": user_id},
        {"_id": 0, "id": 1}
    ).to_list(1000)
    
    # إضافة المستخدمين المباشرين
    for sub in direct_subordinates:
        sub_id = sub['id']
        if sub_id not in user_ids:
            user_ids.append(sub_id)
            # البحث بشكل تكراري عن المستخدمين الفرعيين للمستخدمين الفرعيين
            nested_ids = await get_all_subordinate_user_ids(sub_id, include_self=False)
            for nested_id in nested_ids:
                if nested_id not in user_ids:
                    user_ids.append(nested_id)
    
    return user_ids


# ربط المشاريع بالمحافظات (من الفرونت إند)
PROJECT_GOVERNORATES = {
    'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط': [
        'الدوادمي', 'عفيف', 'شقراء', 'مرات', 'القصب', 'المزاحمية', 'ضرماء', 'القويعية', 'الرين'
    ],
    'مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط': [
        'الزلفي', 'المجمعة', 'الغاط', 'رماح', 'ثادق', 'حريملاء'
    ],
    'مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط': [
        'وادي الدواسر', 'السليل', 'الأفلاج', 'الحريق', 'حوطة بني تميم', 'الخرج', 'الحوطة'
    ]
}


def get_total_governorates_count_for_projects(projects: List[str]) -> int:
    """
    حساب إجمالي عدد المحافظات في المشاريع المحددة
    
    Args:
        projects: قائمة المشاريع
    
    Returns:
        إجمالي عدد المحافظات (بدون تكرار)
    """
    if not projects or len(projects) == 0:
        # إذا لم يتم تحديد مشاريع، إرجاع جميع المحافظات
        all_govs = []
        for govs in PROJECT_GOVERNORATES.values():
            all_govs.extend(govs)
        return len(set(all_govs))
    
    # جمع المحافظات من المشاريع المحددة
    governorates = []
    for project in projects:
        if project in PROJECT_GOVERNORATES:
            governorates.extend(PROJECT_GOVERNORATES[project])
    
    return len(set(governorates))  # إزالة التكرار


# ============= AUTH ROUTES =============

@api_router.post("/auth/register", response_model=UserResponse)
async def register(user_data: UserCreate, current_user: User = Depends(get_current_user)):
    existing_user = await db.users.find_one({"username": user_data.username})
    if existing_user:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # التحقق من البريد الإلكتروني فقط إذا تم إدخاله
    if user_data.email:
        existing_email = await db.users.find_one({"email": user_data.email})
        if existing_email:
            raise HTTPException(status_code=400, detail="Email already exists")
    
    hashed_password = get_password_hash(user_data.password)
    user_dict = user_data.model_dump()
    user_dict.pop('password')
    
    # تحديد إذا كان المستخدم الجديد يمكنه إنشاء مستخدمين فرعيين
    # - إذا كان المُنشئ admin → يمكنه
    # - إذا كان المُنشئ user → لا يمكنه (منع التداخل)
    can_create = current_user.role == 'admin'
    
    user_obj = User(**user_dict, hashed_password=hashed_password, created_by=current_user.id, can_create_subusers=can_create)
    
    doc = user_obj.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.users.insert_one(doc)
    
    return UserResponse(**user_obj.model_dump())


@api_router.post("/auth/login", response_model=Token)
async def login(login_data: UserLogin):
    user_doc = await db.users.find_one({"username": login_data.username}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    
    if isinstance(user_doc.get('created_at'), str):
        user_doc['created_at'] = datetime.fromisoformat(user_doc['created_at'])
    
    # Ensure projects field exists (for backward compatibility)
    if 'projects' not in user_doc:
        user_doc['projects'] = []
    # Ensure governorates field exists (for backward compatibility)
    if 'governorates' not in user_doc:
        user_doc['governorates'] = []
    
    # Handle legacy 'password' field name (should be 'hashed_password')
    if 'password' in user_doc and 'hashed_password' not in user_doc:
        user_doc['hashed_password'] = user_doc.pop('password')
    
    user = User(**user_doc)
    
    if not verify_password(login_data.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Incorrect username or password")
    
    if not user.is_active:
        raise HTTPException(status_code=400, detail="Inactive user")
    
    access_token = create_access_token(data={"sub": user.id})
    
    return Token(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(**user.model_dump())
    )


@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return UserResponse(**current_user.model_dump())


@api_router.put("/auth/update-profile")
async def update_profile(
    profile_data: ProfileUpdate,
    current_user: User = Depends(get_current_user)
):
    update_data = {}
    
    # تحديث الاسم
    if profile_data.full_name:
        update_data["full_name"] = profile_data.full_name
    
    # تحديث كلمة المرور
    if profile_data.current_password and profile_data.new_password:
        # التحقق من كلمة المرور الحالية
        if not verify_password(profile_data.current_password, current_user.hashed_password):
            raise HTTPException(status_code=400, detail="كلمة المرور الحالية غير صحيحة")
        
        # تحديث كلمة المرور
        update_data["hashed_password"] = get_password_hash(profile_data.new_password)
    
    if not update_data:
        raise HTTPException(status_code=400, detail="لا توجد بيانات للتحديث")
    
    # تحديث في قاعدة البيانات
    await db.users.update_one({"id": current_user.id}, {"$set": update_data})
    
    return {"message": "تم تحديث الملف الشخصي بنجاح"}


@api_router.post("/auth/upload-profile-picture")
async def upload_profile_picture(
    data: dict,
    current_user: User = Depends(get_current_user)
):
    """رفع الصورة الشخصية للمستخدم (base64)"""
    try:
        picture = data.get('picture')
        
        if not picture:
            raise HTTPException(status_code=400, detail="لم يتم إرسال الصورة")
        
        # التحقق من صحة base64
        if not picture.startswith('data:image'):
            raise HTTPException(status_code=400, detail="تنسيق الصورة غير صحيح")
        
        # تحديث الصورة في قاعدة البيانات
        await db.users.update_one(
            {"id": current_user.id},
            {"$set": {"profile_picture": picture}}
        )
        
        return {
            "message": "تم رفع الصورة الشخصية بنجاح",
            "profile_picture": picture
        }
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"خطأ في رفع الصورة: {str(e)}")


# ============= USER MANAGEMENT =============

@api_router.get("/users", response_model=List[UserResponse])
async def get_all_users(current_user: User = Depends(get_current_user)):
    # كل مستخدم (بما فيهم المسؤول) يرى فقط المستخدمين الذين أضافهم
    users = await db.users.find({"created_by": current_user.id}, {"_id": 0}).to_list(1000)
    
    for user in users:
        if isinstance(user.get('created_at'), str):
            user['created_at'] = datetime.fromisoformat(user['created_at'])
        # Ensure projects field exists (for backward compatibility)
        if 'projects' not in user:
            user['projects'] = []
        # Ensure governorates field exists (for backward compatibility)
        if 'governorates' not in user:
            user['governorates'] = []
        # Ensure title field exists (for backward compatibility)
        if 'title' not in user:
            user['title'] = None
        # Ensure created_by field exists (for backward compatibility)
        if 'created_by' not in user:
            user['created_by'] = None
        # Ensure can_create_subusers field exists (for backward compatibility)
        if 'can_create_subusers' not in user:
            user['can_create_subusers'] = user.get('role') == 'admin'  # admin يمكنه دائماً
    
    return [UserResponse(**user) for user in users]


class UserUpdate(BaseModel):
    username: Optional[str] = None
    full_name: Optional[str] = None
    title: Optional[str] = None
    password: Optional[str] = None

@api_router.put("/users/{user_id}")
async def update_user(
    user_id: str,
    user_update: UserUpdate,
    current_user: User = Depends(get_current_user)
):
    """تحديث معلومات المستخدم - يمكن للـ Admin والمستوى 2 تعديل المستخدمين التابعين لهم"""
    # البحث عن المستخدم المراد تحديثه
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    # التحقق من الصلاحيات
    is_admin = current_user.role == "admin"
    is_level2 = current_user.can_create_subusers
    is_own_user = current_user.id == user_id
    is_creator = user_doc.get('created_by') == current_user.id
    
    # السماح بالتعديل في الحالات التالية:
    # 1. Admin يمكنه تعديل أي مستخدم
    # 2. المستوى 2 يمكنه تعديل المستخدمين الذين أنشأهم
    # 3. المستخدم يمكنه تعديل معلوماته الخاصة
    if not (is_admin or (is_level2 and is_creator) or is_own_user):
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية لتعديل هذا المستخدم")
    
    update_data = {}
    
    # تحديث اسم المستخدم
    if user_update.username is not None and user_update.username.strip():
        # التحقق من عدم وجود اسم مستخدم مكرر
        existing = await db.users.find_one({"username": user_update.username, "id": {"$ne": user_id}})
        if existing:
            raise HTTPException(status_code=400, detail="اسم المستخدم موجود بالفعل")
        update_data["username"] = user_update.username.strip()
    
    # تحديث الاسم الكامل
    if user_update.full_name is not None and user_update.full_name.strip():
        update_data["full_name"] = user_update.full_name.strip()
    
    # تحديث اللقب
    if user_update.title is not None:
        update_data["title"] = user_update.title.strip()
    
    # تحديث كلمة المرور
    if user_update.password is not None and user_update.password.strip():
        from passlib.context import CryptContext
        pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
        update_data["hashed_password"] = pwd_context.hash(user_update.password)
    
    # تنفيذ التحديث
    if update_data:
        await db.users.update_one({"id": user_id}, {"$set": update_data})
        return {"message": "تم تحديث المستخدم بنجاح"}
    else:
        return {"message": "لا توجد تعديلات للحفظ"}


@api_router.put("/users/{user_id}/toggle-active")
async def toggle_user_active(user_id: str, current_user: User = Depends(get_current_user)):
    # السماح للمسؤول والمستوى 2 بالتعطيل/التفعيل
    if not (current_user.role == "admin" or current_user.can_create_subusers):
        raise HTTPException(status_code=403, detail="Not authorized")
    
    user_doc = await db.users.find_one({"id": user_id}, {"_id": 0})
    if not user_doc:
        raise HTTPException(status_code=404, detail="User not found")
    
    new_status = not user_doc['is_active']
    await db.users.update_one({"id": user_id}, {"$set": {"is_active": new_status}})
    
    return {"message": "User status updated", "is_active": new_status}


@api_router.delete("/users/{user_id}")
async def delete_user(user_id: str, current_user: User = Depends(get_current_user)):
    # السماح للمسؤول والمستوى 2 بالحذف
    if not (current_user.role == "admin" or current_user.can_create_subusers):
        raise HTTPException(status_code=403, detail="Not authorized")
    
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    
    result = await db.users.delete_one({"id": user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="User not found")
    
    return {"message": "User deleted successfully"}



@api_router.delete("/users/bulk/delete-all")
async def delete_all_users(current_user: User = Depends(get_current_admin_user)):
    """حذف جميع المستخدمين ما عدا المسؤول الحالي"""
    result = await db.users.delete_many({"id": {"$ne": current_user.id}})
    
    return {
        "message": f"تم حذف {result.deleted_count} مستخدم بنجاح",
        "deleted_count": result.deleted_count
    }


# ============= REPORTS ROUTES =============

@api_router.post("/reports", response_model=ReportResponse)
async def create_report(
    report_number: str = Form(...),
    license_number: str = Form(...),
    report_type: str = Form(...),
    status: str = Form(...),
    governorate: str = Form(...),
    project: str = Form(...),
    depth_meters: float = Form(...),
    diameter_mm: float = Form(...),
    contractor: str = Form(...),
    latitude: Optional[str] = Form(None),
    longitude: Optional[str] = Form(None),
    asphalt_license_issued: Optional[str] = Form("false"),
    wfm_closed: Optional[str] = Form("false"),
    notes: Optional[str] = Form(None),
    created_at: Optional[str] = Form(None),
    closed_at: Optional[str] = Form(None),
    remove_closed_at: Optional[str] = Form(None),  # فلاج لحذف التاريخ
    images: List[UploadFile] = File(default=[]),
    current_user: User = Depends(get_current_user)
):
    # ⚡ فحص سريع وبسيط
    existing_report = await db.reports.find_one({
        "report_number": report_number,
        "is_deleted": False
    }, {"_id": 1})
    
    if existing_report:
        raise HTTPException(
            status_code=400,
            detail=f"رقم البلاغ '{report_number}' موجود مسبقاً. الرجاء استخدام رقم بلاغ آخر."
        )
    
    # ⚡ معالجة الصور - فقط قراءة بدون معالجة إضافية
    image_data = []
    if images:
        import asyncio
        
        async def process_single_image(image):
            content = await image.read()
            encoded = base64.b64encode(content).decode('utf-8')
            return f"data:{image.content_type};base64,{encoded}"
        
        # معالجة جميع الصور بشكل متوازي للسرعة
        image_data = await asyncio.gather(*[process_single_image(img) for img in images])
    
    # تحديد تاريخ الاستلام
    if created_at:
        created_at_dt = datetime.fromisoformat(created_at)
    else:
        created_at_dt = datetime.now(timezone.utc)
    
    # تحديد تاريخ الإغلاق
    closed_at_dt = None
    if closed_at:
        closed_at_dt = datetime.fromisoformat(closed_at)
    
    # ⚡ إنشاء الوثيقة مباشرة - أسرع!
    doc = {
        "id": str(uuid4()),
        "report_number": report_number,
        "report_date": None,
        "license_number": license_number,
        "report_type": report_type,
        "status": status,
        "governorate": governorate,
        "project": project,
        "depth_meters": depth_meters,
        "diameter_mm": diameter_mm,
        "contractor": contractor,
        "latitude": latitude,
        "longitude": longitude,
        "asphalt_license_issued": (asphalt_license_issued.lower() == "true" if asphalt_license_issued else False),
        "wfm_closed": (wfm_closed.lower() == "true" if wfm_closed else False),
        "notes": notes or '',
        "images": image_data,
        "created_by": current_user.id,
        "created_by_name": current_user.full_name,
        "created_at": created_at_dt,
        "added_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
        "closed_at": closed_at_dt,
        "deleted_at": None,
        "is_deleted": False,
        "review_status": "بانتظار المراجعة",
        "reviewed_by": None,
        "reviewed_at": None
    }
    
    # ⚡ حفظ مباشر - بدون Pydantic overhead
    await db.reports.insert_one(doc)
    
    # ⚡ مسح الـ cache لتحديث الإحصائيات فوراً
    global stats_cache
    stats_cache.clear()
    
    # إرجاع مع ReportResponse للتوافق
    return ReportResponse(**doc)


@api_router.get("/reports")
async def get_reports(
    search: Optional[str] = Query(None),
    license_number: Optional[str] = Query(None),
    governorate: Optional[str] = Query(None),
    project: Optional[str] = Query(None),
    contractor: Optional[str] = Query(None),
    report_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    license_status: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    my_reports: Optional[bool] = Query(False),
    created_by: Optional[str] = Query(None),
    page: Optional[int] = Query(1, ge=1),
    limit: Optional[int] = Query(20, ge=1, le=100),
    current_user: User = Depends(get_current_user)
):
    query = {"is_deleted": False}
    
    # قائمة المستخدمين الذين يرون بلاغاتهم فقط تلقائياً (بدون تفعيل "بلاغاتي")
    # هؤلاء المستخدمون لا يمكنهم رؤية تقارير الآخرين أبداً
    restricted_users = ["Mohamed Esmat", "ElShazly"]
    
    # ========== منطق صلاحيات المشروعات والمحافظات ==========
    # Admin: يرى كل شيء بدون قيود (إلا إذا فعّل my_reports)
    if current_user.role != "admin":
        # المستخدم ليس Admin - نطبق فلاتر المشاريع والمحافظات
        
        # 1. فلترة حسب المشاريع (إذا كانت محددة)
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
        
        # 2. فلترة حسب المحافظات (إذا كانت محددة)
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    # ========== منطق فلترة created_by ==========
    created_by_filter = None
    
    # الحالة 1: مستخدم مقيد (يرى تقاريره فقط دائماً)
    if current_user.role != "admin" and current_user.username in restricted_users:
        created_by_filter = {
            "$or": [
                {"created_by": current_user.id},
                {"created_by": current_user.username}
            ]
        }
    # الحالة 2: مستخدم عادي أو admin فعّل "بلاغاتي"
    elif my_reports:
        created_by_filter = {
            "$or": [
                {"created_by": current_user.id},
                {"created_by": current_user.username}
            ]
        }
    # الحالة 3: admin أو مراجع بدون my_reports - يرى كل التقارير في نطاق صلاحياته
    # (لا حاجة لأي فلتر created_by)
    
    # ========== دمج فلاتر البحث ==========
    search_filter = None
    if search:
        search_filter = {
            "$or": [
                {"report_number": {"$regex": search, "$options": "i"}},
                {"license_number": {"$regex": search, "$options": "i"}}
            ]
        }
    
    # دمج الفلاتر باستخدام $and
    if created_by_filter and search_filter:
        query["$and"] = [created_by_filter, search_filter]
    elif created_by_filter:
        query.update(created_by_filter)
    elif search_filter:
        query.update(search_filter)
    
    if license_number:
        query["license_number"] = {"$regex": license_number, "$options": "i"}
    
    if governorate:
        query["governorate"] = governorate
    
    # فلترة حسب المشروع المحدد (مع التأكد من الصلاحيات)
    if project:
        # إذا كان المستخدم غير admin وله مشاريع محددة
        if current_user.role != "admin" and len(current_user.projects) > 0:
            # تأكد أن المشروع المطلوب ضمن صلاحيات المستخدم
            if project in current_user.projects:
                query["project"] = project  # فلترة حسب المشروع المحدد فقط
            else:
                # المشروع خارج صلاحيات المستخدم - لن يتم إرجاع أي بلاغات
                query["project"] = {"$in": []}  # استعلام فارغ
        else:
            # Admin أو مستخدم بدون قيود - يمكنه رؤية أي مشروع
            query["project"] = project
    
    if contractor:
        query["contractor"] = contractor
    
    if report_type:
        query["report_type"] = report_type
    
    if status:
        query["status"] = status
    
    # فلتر حسب المستخدم (للـ Admin ومستوى 2 ومحمود هارون ومدحت)
    if created_by:
        # البحث بـ username أو user_id
        if "$and" in query:
            # إذا كان هناك $and موجود، نضيف شرط جديد
            query["$and"].append({
                "$or": [
                    {"created_by": created_by},
                    {"created_by": {"$regex": created_by, "$options": "i"}}
                ]
            })
        else:
            # إذا لم يكن هناك $and، نستخدم created_by مباشرة
            query["created_by"] = created_by
    
    # فلترة حسب حالة الرخصة أو الحالة
    if license_status == 'status_fixed':
        # تم الإصلاح فقط
        query["status"] = "تم الإصلاح"
    elif license_status == 'status_asphalt':
        # تم الإصلاح - ومتبقي الأسفلت
        query["status"] = "تم الإصلاح-ومتبقي الأسفلت"
    elif license_status == 'review_pending':
        query["review_status"] = "بانتظار المراجعة"
    elif license_status == 'license_issued':
        # تم إصدار رخص (رقم الرخصة != "لم يتم إصدار رخصة")
        query["license_number"] = {"$ne": "لم يتم إصدار رخصة", "$nin": [None, ""]}
    elif license_status == 'license_not_issued':
        # لم يتم إصدار رخصة
        query["$or"] = [
            {"license_number": "لم يتم إصدار رخصة"},
            {"license_number": None},
            {"license_number": ""},
            {"license_number": {"$exists": False}}
        ]
    
    # فلترة بتاريخ استلام البلاغ (created_at) - يدعم string و datetime
    if date_from or date_to:
        from datetime import datetime as dt, timedelta
        
        try:
            if date_from and date_to:
                # كلا التاريخين موجودان
                date_from_obj = dt.fromisoformat(date_from)
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                
                # فلتر يدعم string و datetime
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00", "$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$gte": date_from_obj, "$lt": next_day}}
                    ]
                }
            elif date_from:
                date_from_obj = dt.fromisoformat(date_from)
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00"}},
                        {"created_at": {"$gte": date_from_obj}}
                    ]
                }
            elif date_to:
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                date_filter = {
                    "$or": [
                        {"created_at": {"$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$lt": next_day}}
                    ]
                }
            
            # إضافة فلتر التاريخ للـ query
            if "$and" in query:
                query["$and"].append(date_filter)
            elif "$or" in query:
                query = {"$and": [{"$or": query.pop("$or")}, date_filter]}
            else:
                if "$or" in date_filter:
                    query["$and"] = [date_filter]
                else:
                    query.update(date_filter)
        except Exception as e:
            print(f"Date filter error: {e}")
    
    # حساب العدد الكلي للتقارير
    total_count = await db.reports.count_documents(query)
    
    # حساب عدد الصفحات وموقع البداية
    skip = (page - 1) * limit
    
    # جلب البلاغات مع الترقيم (بدون الصور لتسريع الاستجابة)
    projection = {"_id": 0, "images": 0}  # استبعاد الصور
    reports = await db.reports.find(query, projection).sort("created_at", -1).skip(skip).limit(limit).to_list(limit)
    
    # Debug logging
    import logging
    logging.info(f"Reports query: {query}, Count: {len(reports)}")
    
    for report in reports:
        if isinstance(report.get('report_date'), str):
            report['report_date'] = datetime.fromisoformat(report['report_date'])
        if isinstance(report.get('created_at'), str):
            report['created_at'] = datetime.fromisoformat(report['created_at'])
        if isinstance(report.get('added_at'), str):
            report['added_at'] = datetime.fromisoformat(report['added_at'])
        elif not report.get('added_at'):
            # للبلاغات القديمة التي لا تحتوي على added_at، استخدم created_at
            report['added_at'] = report.get('created_at')
        if isinstance(report.get('updated_at'), str):
            report['updated_at'] = datetime.fromisoformat(report['updated_at'])
        if report.get('deleted_at') and isinstance(report['deleted_at'], str):
            report['deleted_at'] = datetime.fromisoformat(report['deleted_at'])
        # Ensure closed_at field exists (for backward compatibility)
        if 'closed_at' not in report:
            report['closed_at'] = None
        elif report.get('closed_at') and isinstance(report['closed_at'], str):
            report['closed_at'] = datetime.fromisoformat(report['closed_at'])
        # Ensure project field exists (for backward compatibility)
        if 'project' not in report:
            report['project'] = 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'
        # Ensure new fields exist (for backward compatibility)
        if 'latitude' not in report:
            report['latitude'] = None
        if 'longitude' not in report:
            report['longitude'] = None
        if 'asphalt_license_issued' not in report:
            report['asphalt_license_issued'] = False
        
        # إضافة اسم المستخدم الذي أضاف البلاغ
        if report.get('created_by'):
            user = await db.users.find_one({"id": report['created_by']}, {"_id": 0, "full_name": 1, "title": 1})
            if user:
                title = user.get('title', '')
                name = user.get('full_name', 'غير معروف')
                report['created_by_name'] = f"{title} {name}".strip() if title else name
            else:
                report['created_by_name'] = 'غير معروف'
        else:
            report['created_by_name'] = 'غير معروف'
    
    # إرجاع البيانات مع معلومات الترقيم
    return {
        "reports": [ReportResponse(**report).model_dump() for report in reports],
        "total_count": total_count,
        "page": page,
        "limit": limit,
        "total_pages": (total_count + limit - 1) // limit  # حساب عدد الصفحات
    }


@api_router.get("/governorates")
async def get_governorates(
    project: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """Get governorates based on project and user permissions"""
    try:
        # Define all governorates for each project (as in User management)
        PROJECT_GOVERNORATES = {
            "مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط": [
                "الدوادمي", "مرات", "ضرماء", "عفيف", "القصب", "القويعية", "شقراء", "المزاحمية", "الرين"
            ],
            "مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط": [
                "الزلفي", "رماح", "المجمعة", "ثادق", "الغاط", "حريملاء"
            ],
            "مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط": [
                "وادي الدواسر", "الحريق", "الحوطة", "السليل", "حوطة بني تميم", "الأفلاج", "الخرج"
            ]
        }
        
        if not project:
            return []
        
        # Get all governorates for the selected project
        all_governorates = PROJECT_GOVERNORATES.get(project, [])
        
        # Apply user permissions
        # 1. Admin - sees all governorates of selected project
        if current_user.role == "admin":
            return sorted(all_governorates)
        
        # 2. Check if user has project access
        if not current_user.projects or project not in current_user.projects:
            return []
        
        # 3. Users with ALL governorates of their project (Level 2 or special Level 3)
        # If user has ALL governorates of the project assigned, show all
        if current_user.governorates and set(current_user.governorates) == set(all_governorates):
            return sorted(all_governorates)
        
        # 4. Users with specific governorates (Level 3)
        if current_user.governorates:
            filtered = [g for g in all_governorates if g in current_user.governorates]
            return sorted(filtered)
        
        # 5. Users with project but no specific governorates (Level 2)
        # If user has project but no governorates list, show all governorates
        return sorted(all_governorates)
        
    except Exception as e:
        import logging
        logging.error(f"Error fetching governorates: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/reports/stats")
async def get_reports_stats(
    project: Optional[str] = Query(None),
    month: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """الحصول على إحصائيات البلاغات بسرعة مع caching"""
    
    # Check cache first
    cache_key = f"stats_{current_user.id}_{project}_{month}"
    current_time = time.time()
    
    if cache_key in stats_cache:
        cached_data, cached_time = stats_cache[cache_key]
        if current_time - cached_time < CACHE_TTL:
            # Return cached data
            return cached_data
    
    # بناء الفلتر - يجب تضمين البلاغات غير المحذوفة فقط
    query_filter = {"is_deleted": False}
    
    # قائمة المستخدمين الذين يرون بلاغاتهم فقط
    restricted_users = ["Mohamed Esmat", "ElShazly"]
    
    # التصفية الهرمية: عرض إحصائيات تقارير المستخدم + المستخدمين الفرعيين
    if current_user.role != 'admin':
        # إذا كان لديه صلاحيات محافظات محددة (ليس جميع المحافظات)
        if len(current_user.governorates) > 0:
            # المحافظات
            query_filter['governorate'] = {'$in': current_user.governorates}
            
            # فقط محمد عصمت والشاذلي يرون بلاغاتهم فقط
            if current_user.username in restricted_users:
                query_filter['$or'] = [
                    {'created_by': current_user.id},
                    {'created_by': current_user.username}
                ]
        else:
            # لديه صلاحية جميع المحافظات (قائمة فارغة) - لا يوجد فلتر محافظات
            pass
        
        # تصفية حسب صلاحيات المشاريع إذا كانت محددة
        if len(current_user.projects) > 0:
            if project:
                # التحقق من أن المشروع المطلوب في صلاحيات المستخدم
                if project not in current_user.projects:
                    return {
                        'total': 0,
                        'fixed': 0,
                        'asphalt_remaining': 0,
                        'licensed': 0,
                        'unlicensed': 0,
                        'terrestrial': 0,
                        'tile': 0,
                        'asphalt': 0
                    }
                query_filter['project'] = project
            else:
                query_filter['project'] = {'$in': current_user.projects}
        elif project:
            query_filter['project'] = project
    elif project:
        # Admin مع تحديد مشروع معين
        query_filter['project'] = project
    
    # تصفية حسب الشهر
    if month:
        from datetime import datetime as dt, timedelta
        
        # month format: "2024-01" or "2025-12"
        year, month_num = month.split('-')
        
        # Calculate start and end dates
        date_from_obj = dt(int(year), int(month_num), 1, 0, 0, 0, tzinfo=timezone.utc)
        
        # Calculate first day of next month
        if int(month_num) == 12:
            date_to_obj = dt(int(year) + 1, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
        else:
            date_to_obj = dt(int(year), int(month_num) + 1, 1, 0, 0, 0, tzinfo=timezone.utc)
        
        # فلتر بتاريخ استلام البلاغ - يدعم string و datetime
        start_str = f"{month}-01T00:00:00"
        end_str = date_to_obj.strftime("%Y-%m-%dT00:00:00")
        
        date_filter = {
            "$or": [
                # للبلاغات المخزنة كـ string
                {"created_at": {"$gte": start_str, "$lt": end_str}},
                # للبلاغات المخزنة كـ datetime
                {"created_at": {"$gte": date_from_obj, "$lt": date_to_obj}}
            ]
        }
        
        # إضافة فلتر التاريخ للـ query
        if "$or" in query_filter:
            query_filter["$and"] = [{"$or": query_filter.pop("$or")}, date_filter]
        else:
            query_filter.update(date_filter)
    
    # استعلامات aggregate للسرعة
    pipeline = [
        {'$match': query_filter},
        {
            '$facet': {
                'total': [{'$count': 'count'}],
                'fixed': [
                    {'$match': {'status': 'تم الإصلاح'}},
                    {'$count': 'count'}
                ],
                'asphalt_remaining': [
                    {'$match': {'$or': [
                        {'status': 'بانتظار الأسفلت'},
                        {'status': 'تم الإصلاح-ومتبقي الأسفلت'}
                    ]}},
                    {'$count': 'count'}
                ],
                'asphalt_reports': [
                    {'$match': {'report_type': 'أسفلت'}},
                    {
                        '$group': {
                            '_id': None,
                            'total': {'$sum': 1},
                            'licensed': {
                                '$sum': {
                                    '$cond': [
                                        {
                                            '$and': [
                                                {'$ne': ['$license_number', 'لم يتم إصدار رخصة']},
                                                {'$ne': ['$license_number', None]}
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            },
                            'unlicensed': {
                                '$sum': {
                                    '$cond': [
                                        {
                                            '$or': [
                                                {'$eq': ['$license_number', 'لم يتم إصدار رخصة']},
                                                {'$eq': ['$license_number', None]}
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            }
                        }
                    }
                ],
                'tile_reports': [
                    {'$match': {'report_type': 'بلاط'}},
                    {
                        '$group': {
                            '_id': None,
                            'total': {'$sum': 1},
                            'licensed': {
                                '$sum': {
                                    '$cond': [
                                        {
                                            '$and': [
                                                {'$ne': ['$license_number', 'لم يتم إصدار رخصة']},
                                                {'$ne': ['$license_number', None]}
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            },
                            'unlicensed': {
                                '$sum': {
                                    '$cond': [
                                        {
                                            '$or': [
                                                {'$eq': ['$license_number', 'لم يتم إصدار رخصة']},
                                                {'$eq': ['$license_number', None]}
                                            ]
                                        },
                                        1,
                                        0
                                    ]
                                }
                            }
                        }
                    }
                ],
                'by_type': [
                    {
                        '$group': {
                            '_id': '$report_type',
                            'count': {'$sum': 1}
                        }
                    }
                ]
            }
        }
    ]
    
    # استخدام allowDiskUse للعمليات الكبيرة
    result = await db.reports.aggregate(pipeline, allowDiskUse=True).to_list(1)
    
    if not result:
        return {
            'total': 0,
            'fixed': 0,
            'asphalt_remaining': 0,
            'licensed': 0,
            'unlicensed': 0,
            'terrestrial': 0,
            'tile': 0,
            'asphalt': 0
        }
    
    data = result[0]
    
    # استخراج النتائج
    total = data['total'][0]['count'] if data['total'] else 0
    fixed = data['fixed'][0]['count'] if data['fixed'] else 0
    asphalt_remaining = data['asphalt_remaining'][0]['count'] if data['asphalt_remaining'] else 0
    
    asphalt_stats = data['asphalt_reports'][0] if data['asphalt_reports'] else {}
    licensed = asphalt_stats.get('licensed', 0)
    unlicensed = asphalt_stats.get('unlicensed', 0)
    
    tile_stats = data['tile_reports'][0] if data['tile_reports'] else {}
    tile_licensed = tile_stats.get('licensed', 0)
    tile_unlicensed = tile_stats.get('unlicensed', 0)
    
    # حساب الأنواع
    by_type = {item['_id']: item['count'] for item in data['by_type']}
    terrestrial = by_type.get('ترابي', 0)
    tile = by_type.get('بلاط', 0)
    # دعم كل من "أسفلت" و "إسفلت"
    asphalt = by_type.get('أسفلت', 0) + by_type.get('إسفلت', 0) + by_type.get('اسفلت', 0)
    
    result = {
        'total': total,
        'fixed': fixed,
        'asphalt_remaining': asphalt_remaining,
        'licensed': licensed,
        'unlicensed': unlicensed,
        'tile_licensed': tile_licensed,
        'tile_unlicensed': tile_unlicensed,
        'terrestrial': terrestrial,
        'tile': tile,
        'asphalt': asphalt
    }
    
    # Store in cache
    stats_cache[cache_key] = (result, current_time)
    
    return result


@api_router.get("/reports/governorate-72h-counts")
async def get_governorate_48h_counts(
    project: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """جلب عدد البلاغات لكل محافظة في آخر 48 ساعة بناءً على timestamp"""
    from datetime import timedelta
    
    # حساب الوقت قبل 72 ساعة بالضبط
    seventy_two_hours_ago = datetime.now(timezone.utc) - timedelta(hours=72)
    
    # Use $or to search in both created_at and added_at fields (لدعم البيانات المختلطة)
    query = {
        "is_deleted": False,
        "$or": [
            {"created_at": {"$gte": seventy_two_hours_ago.isoformat()}},
            {"added_at": {"$gte": seventy_two_hours_ago}}
        ]
    }
    
    # إضافة فلتر المشروع
    if project:
        query["project"] = project
    
    # التصفية الهرمية حسب الصلاحيات
    if current_user.role != "admin":
        if current_user.projects:
            if project and project not in current_user.projects:
                return []
            elif not project:
                query["project"] = {"$in": current_user.projects}
        
        if current_user.governorates:
            query["governorate"] = {"$in": current_user.governorates}
            
            total_govs = get_total_governorates_count_for_projects(current_user.projects)
            if len(current_user.governorates) < (total_govs * 0.85):
                allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
                query["created_by"] = {"$in": allowed_user_ids}
        else:
            allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
            query["created_by"] = {"$in": allowed_user_ids}
    
    # Aggregation لتجميع حسب المحافظة
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": "$governorate",
                "count": {"$sum": 1}
            }
        },
        {"$sort": {"count": -1}}  # ترتيب حسب العدد تنازلياً
    ]
    
    result = await db.reports.aggregate(pipeline).to_list(100)
    
    # تحويل النتيجة إلى قائمة
    governorate_counts = [
        {"governorate": item['_id'], "count": item['count']} 
        for item in result if item['_id']  # تجاهل القيم الفارغة
    ]
    
    return governorate_counts


@api_router.get("/reports/last-72-hours-list")
async def get_reports_last_72_hours_list(
    project: Optional[str] = Query(None),
    governorate: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """جلب قائمة البلاغات خلال آخر 48 ساعة (بناءً على created_at timestamp)"""
    from datetime import timedelta
    
    # حساب الوقت قبل 72 ساعة بالضبط (timestamp)
    seventy_two_hours_ago = datetime.now(timezone.utc) - timedelta(hours=72)
    
    # Use $or to search in both created_at and added_at fields
    query = {
        "is_deleted": False,
        "$or": [
            {"created_at": {"$gte": seventy_two_hours_ago.isoformat()}},
            {"added_at": {"$gte": seventy_two_hours_ago}}
        ]
    }
    
    # إضافة فلاتر المشروع والمحافظة
    if project:
        query["project"] = project
    if governorate:
        query["governorate"] = governorate
    
    # التصفية الهرمية حسب الصلاحيات
    if current_user.role != "admin":
        if current_user.projects:
            if project and project not in current_user.projects:
                return {"reports": []}
            elif not project:
                query["project"] = {"$in": current_user.projects}
        
        if current_user.governorates:
            if governorate and governorate not in current_user.governorates:
                return {"reports": []}
            elif not governorate:
                query["governorate"] = {"$in": current_user.governorates}
            
            total_govs = get_total_governorates_count_for_projects(current_user.projects)
            if len(current_user.governorates) < (total_govs * 0.85):
                allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
                query["created_by"] = {"$in": allowed_user_ids}
        else:
            allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
            query["created_by"] = {"$in": allowed_user_ids}
    
    # جلب البلاغات (بدون الصور)
    projection = {"_id": 0, "images": 0}
    reports = await db.reports.find(query, projection).sort("created_at", -1).to_list(1000)
    
    # معالجة التواريخ
    for report in reports:
        if isinstance(report.get('created_at'), str):
            report['created_at'] = datetime.fromisoformat(report['created_at'])
        if isinstance(report.get('report_date'), str):
            report['report_date'] = datetime.fromisoformat(report['report_date'])
    
    return {"reports": reports}


@api_router.get("/reports/last-72-hours")
async def get_reports_last_72_hours(
    project: Optional[str] = Query(None),
    governorate: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """الحصول على عدد البلاغات خلال 48 ساعة لكل محافظة أو محافظة محددة"""
    from datetime import timedelta
    
    # حساب الوقت قبل 72 ساعة (timestamp)
    seventy_two_hours_ago = datetime.now(timezone.utc) - timedelta(hours=72)
    
    # Use $or to search in both created_at and added_at fields
    query = {
        "is_deleted": False,
        "$or": [
            {"created_at": {"$gte": seventy_two_hours_ago.isoformat()}},
            {"added_at": {"$gte": seventy_two_hours_ago}}
        ]
    }
    
    # إضافة فلاتر المشروع والمحافظة إذا تم تحديدها
    if project:
        query["project"] = project
    if governorate:
        query["governorate"] = governorate
    
    # التصفية الهرمية حسب الصلاحيات
    if current_user.role != "admin":
        # تصفية حسب صلاحيات المشاريع
        if current_user.projects:
            if project:
                # التأكد من أن المشروع المطلوب في صلاحيات المستخدم
                if project not in current_user.projects:
                    return {"governorate": governorate, "count": 0} if governorate else []
            else:
                query["project"] = {"$in": current_user.projects}
        
        # تصفية حسب صلاحيات المحافظات
        if current_user.governorates:
            if governorate:
                # التأكد من أن المحافظة المطلوبة في صلاحيات المستخدم
                if governorate not in current_user.governorates:
                    return {"governorate": governorate, "count": 0}
            else:
                query["governorate"] = {"$in": current_user.governorates}
            
            # حساب إجمالي عدد المحافظات في مشاريع المستخدم
            total_govs = get_total_governorates_count_for_projects(current_user.projects)
            
            # إذا كان لديه محافظات محدودة
            if len(current_user.governorates) < (total_govs * 0.85):
                allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
                query["created_by"] = {"$in": allowed_user_ids}
        else:
            allowed_user_ids = await get_all_subordinate_user_ids(current_user.id, include_self=True)
            query["created_by"] = {"$in": allowed_user_ids}
    
    # إذا تم تحديد محافظة، نرجع العدد مباشرة
    if governorate:
        count = await db.reports.count_documents(query)
        return {"governorate": governorate, "count": count, "project": project}
    
    # جمع البلاغات وتجميعها حسب المحافظة
    pipeline = [
        {"$match": query},
        {
            "$group": {
                "_id": "$governorate",
                "count": {"$sum": 1}
            }
        }
    ]
    
    result = await db.reports.aggregate(pipeline).to_list(100)
    
    # تحويل النتيجة إلى قائمة
    governorate_counts = [{"governorate": item['_id'], "count": item['count']} for item in result]
    
    return governorate_counts


@api_router.get("/reports/{report_id}/images")
async def get_report_images(report_id: str, current_user: User = Depends(get_current_user)):
    """جلب صور بلاغ معين فقط (Lazy Loading)"""
    query = {"id": report_id, "is_deleted": False}
    
    # فلترة حسب صلاحيات المحافظات
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0, "images": 1})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report not found")
    
    return {"images": report_doc.get('images', [])}


@api_router.get("/users/level3")
async def get_level3_users(current_user: User = Depends(get_current_user)):
    """
    إرجاع قائمة مستخدمي المستوى 3 للفلترة
    يظهر فقط للـ Admin ومستوى 2 ومحمود هارون ومدحت
    """
    try:
        # التحقق من الصلاحيات
        is_admin = current_user.role == "admin"
        is_level_2 = current_user.can_create_subusers == True
        is_mahmoud = current_user.username == "Eng Mahmoud Haroun"
        is_medhat = current_user.username == "Medhat Hussien"
        
        if not (is_admin or is_level_2 or is_mahmoud or is_medhat):
            return {"users": []}
        
        # الحصول على مستخدمي المستوى 3 المحددين
        users = await db.users.find(
            {
                "username": {"$in": ["Mohamed Esmat", "ElShazly"]},
                "can_create_subusers": False
            },
            {
                "_id": 0,
                "id": 1,
                "username": 1,
                "full_name": 1
            }
        ).to_list(10)
        
        return {"users": users}
        
    except Exception as e:
        logger.error(f"Error getting level3 users: {str(e)}")
        return {"users": []}


@api_router.get("/reports/my-count")
async def get_my_reports_count(current_user: User = Depends(get_current_user)):
    """
    إرجاع عدد البلاغات التي أدخلها المستخدم الحالي
    """
    try:
        # البحث بالـ user_id أو username
        query = {
            "is_deleted": False,
            "$or": [
                {"created_by": current_user.id},
                {"created_by": current_user.username}
            ]
        }
        
        count = await db.reports.count_documents(query)
        
        return {"count": count}
        
    except Exception as e:
        logger.error(f"Error getting my reports count: {str(e)}")
        return {"count": 0}


@api_router.get("/reports/pending-review-count")
async def get_pending_review_count(current_user: User = Depends(get_current_user)):
    """
    إرجاع عدد البلاغات التي بانتظار المراجعة
    - Admin والمستوى 2: يرون جميع البلاغات حسب مشاريعهم
    - المستوى 3: يرون فقط بلاغاتهم التي أنشأوها
    """
    try:
        # عد البلاغات بانتظار المراجعة
        query = {
            "is_deleted": False,
            "review_status": "بانتظار المراجعة"
        }
        
        governorates = current_user.governorates or []
        projects = current_user.projects or []
        is_level_3 = len(governorates) > 0 and current_user.can_create_subusers != True
        
        if current_user.role == "admin":
            # Admin يرى جميع البلاغات
            pass
        elif is_level_3:
            # المستوى 3: يرى فقط بلاغاته التي أنشأها
            query["created_by"] = current_user.id
        else:
            # المستوى 2: يرى جميع بلاغات مشاريعه
            if len(projects) > 0:
                query["project"] = {"$in": projects}
        
        count = await db.reports.count_documents(query)
        
        return {"count": count}
        
    except Exception as e:
        logger.error(f"Error getting pending review count: {str(e)}")
        return {"count": 0}


@api_router.get("/reports/pending-review-by-governorate")
async def get_pending_review_by_governorate(current_user: User = Depends(get_current_user)):
    """
    إرجاع البلاغات الجديدة (بانتظار المراجعة) مجموعة حسب المحافظة
    - Admin والمستوى 2: يرون جميع البلاغات حسب مشاريعهم
    - المستوى 3: يرون فقط بلاغاتهم التي أنشأوها
    """
    try:
        # بناء query أساسي
        query = {
            "is_deleted": False,
            "review_status": "بانتظار المراجعة"
        }
        
        governorates = current_user.governorates or []
        projects = current_user.projects or []
        is_level_3 = len(governorates) > 0 and current_user.can_create_subusers != True
        
        if current_user.role == "admin":
            # Admin يرى جميع البلاغات
            pass
        elif is_level_3:
            # المستوى 3: يرى فقط بلاغاته التي أنشأها
            query["created_by"] = current_user.id
        else:
            # المستوى 2: يرى جميع بلاغات مشاريعه
            if len(projects) > 0:
                query["project"] = {"$in": projects}
        
        # Aggregation pipeline للحصول على العدد لكل محافظة
        pipeline = [
            {"$match": query},
            {
                "$group": {
                    "_id": "$governorate",
                    "count": {"$sum": 1}
                }
            },
            {"$sort": {"count": -1}}
        ]
        
        result = await db.reports.aggregate(pipeline).to_list(100)
        
        # تحويل النتيجة
        governorate_counts = [
            {"governorate": item['_id'], "count": item['count']} 
            for item in result if item['_id']
        ]
        
        return {"data": governorate_counts, "total": sum(item['count'] for item in governorate_counts)}
        
    except Exception as e:
        logger.error(f"Error getting pending review by governorate: {str(e)}")
        return {"data": [], "total": 0}


@api_router.get("/reports/{report_id}", response_model=ReportResponse)
async def get_report(report_id: str, current_user: User = Depends(get_current_user)):
    query = {"id": report_id, "is_deleted": False}
    
    # فلترة حسب صلاحيات المحافظات (إلا إذا كان admin بدون محافظات محددة)
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report not found")
    
    if isinstance(report_doc.get('report_date'), str):
        report_doc['report_date'] = datetime.fromisoformat(report_doc['report_date'])
    if isinstance(report_doc.get('created_at'), str):
        report_doc['created_at'] = datetime.fromisoformat(report_doc['created_at'])
    if isinstance(report_doc.get('updated_at'), str):
        report_doc['updated_at'] = datetime.fromisoformat(report_doc['updated_at'])
    # Ensure closed_at field exists (for backward compatibility)
    if 'closed_at' not in report_doc:
        report_doc['closed_at'] = None
    elif report_doc.get('closed_at') and isinstance(report_doc['closed_at'], str):
        report_doc['closed_at'] = datetime.fromisoformat(report_doc['closed_at'])
    # Ensure project field exists (for backward compatibility)
    if 'project' not in report_doc:
        report_doc['project'] = 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'
    # Ensure new fields exist (for backward compatibility)
    if 'latitude' not in report_doc:
        report_doc['latitude'] = None
    if 'longitude' not in report_doc:
        report_doc['longitude'] = None
    if 'asphalt_license_issued' not in report_doc:
        report_doc['asphalt_license_issued'] = False
    
    return ReportResponse(**report_doc)


@api_router.put("/reports/{report_id}", response_model=ReportResponse)
async def update_report(
    report_id: str,
    report_number: Optional[str] = Form(None),
    license_number: Optional[str] = Form(None),
    report_type: Optional[str] = Form(None),
    status: Optional[str] = Form(None),
    governorate: Optional[str] = Form(None),
    project: Optional[str] = Form(None),
    depth_meters: Optional[float] = Form(None),
    diameter_mm: Optional[float] = Form(None),
    contractor: Optional[str] = Form(None),
    wfm_closed: Optional[str] = Form(None),
    notes: Optional[str] = Form(None),
    created_at: Optional[str] = Form(None),
    closed_at: Optional[str] = Form(None),
    remove_closed_at: Optional[str] = Form(None),  # فلاج لحذف التاريخ
    images: List[UploadFile] = File(default=[]),
    current_user: User = Depends(get_current_user)
):
    query = {"id": report_id, "is_deleted": False}
    
    # فلترة حسب صلاحيات المشاريع (إلا إذا كان admin بدون مشاريع محددة)
    if current_user.role != "admin" or len(current_user.projects) > 0:
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
    
    # فلترة حسب صلاحيات المحافظات (إلا إذا كان admin بدون محافظات محددة)
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report not found")
    
    # التحقق من تكرار رقم البلاغ (إذا تم تغييره)
    if report_number is not None and report_number != report_doc.get('report_number'):
        existing_report = await db.reports.find_one({
            "report_number": report_number,
            "is_deleted": False,
            "id": {"$ne": report_id}  # استثناء البلاغ الحالي
        })
        
        if existing_report:
            raise HTTPException(
                status_code=400,
                detail=f"رقم البلاغ '{report_number}' موجود مسبقاً. الرجاء استخدام رقم بلاغ آخر."
            )
    
    # التحقق من تكرار رقم الرخصة (إذا تم تغييره وليست "لم يتم إصدار رخصة")
    if license_number is not None and license_number != report_doc.get('license_number'):
        if license_number != "لم يتم إصدار رخصة":
            existing_license = await db.reports.find_one({
                "license_number": license_number,
                "is_deleted": False,
                "id": {"$ne": report_id}  # استثناء البلاغ الحالي
            })
            
            if existing_license:
                raise HTTPException(
                    status_code=400,
                    detail=f"رقم الرخصة '{license_number}' مضاف مسبقاً في بلاغ رقم '{existing_license.get('report_number')}'. الرجاء التحقق من رقم الرخصة."
                )
    
    update_data = {}
    if report_number is not None:
        update_data["report_number"] = report_number
    if license_number is not None:
        update_data["license_number"] = license_number
    if report_type is not None:
        update_data["report_type"] = report_type
    if status is not None:
        update_data["status"] = status
    if governorate is not None:
        update_data["governorate"] = governorate
    if project is not None:
        update_data["project"] = project
    if depth_meters is not None:
        update_data["depth_meters"] = depth_meters
    if diameter_mm is not None:
        update_data["diameter_mm"] = diameter_mm
    if contractor is not None:
        update_data["contractor"] = contractor
    if wfm_closed is not None:
        update_data["wfm_closed"] = (wfm_closed.lower() == "true" if wfm_closed else False)
    # تحديث الملاحظات دائماً (السماح بالحذف عند إرسال string فارغ)
    update_data["notes"] = notes if notes else ""
    if created_at is not None:
        update_data["created_at"] = datetime.fromisoformat(created_at).isoformat()
    
    # تحديث تاريخ الإغلاق - السماح بالتعديل أو الحذف
    if remove_closed_at and remove_closed_at.lower() == "true":
        # حذف التاريخ صراحة
        update_data["closed_at"] = None
    elif closed_at is not None and closed_at.strip():
        # إذا كان التاريخ موجود وغير فارغ
        try:
            from datetime import datetime as dt
            update_data["closed_at"] = dt.fromisoformat(closed_at).isoformat()
        except:
            pass  # تجاهل التواريخ غير الصحيحة
    
    if images and images[0].filename:
        # إضافة الصور الجديدة - معالجة متوازية
        import asyncio
        existing_images = report_doc.get('images', [])
        
        async def process_single_image(image):
            content = await image.read()
            encoded = base64.b64encode(content).decode('utf-8')
            return f"data:{image.content_type};base64,{encoded}"
        
        # معالجة جميع الصور بشكل متوازي
        image_data = await asyncio.gather(*[process_single_image(img) for img in images])
        
        # دمج الصور القديمة مع الجديدة
        update_data["images"] = existing_images + image_data
    
    update_data["updated_at"] = datetime.now(timezone.utc).isoformat()
    
    await db.reports.update_one({"id": report_id}, {"$set": update_data})
    
    updated_report = await db.reports.find_one({"id": report_id}, {"_id": 0})
    
    # ⚡ مسح الـ cache لتحديث الإحصائيات
    global stats_cache
    stats_cache.clear()
    
    if isinstance(updated_report.get('report_date'), str):
        updated_report['report_date'] = datetime.fromisoformat(updated_report['report_date'])
    if isinstance(updated_report.get('created_at'), str):
        updated_report['created_at'] = datetime.fromisoformat(updated_report['created_at'])
    if isinstance(updated_report.get('updated_at'), str):
        updated_report['updated_at'] = datetime.fromisoformat(updated_report['updated_at'])
    
    return ReportResponse(**updated_report)


@api_router.put("/reports/{report_id}/review")
async def update_report_review_status(
    report_id: str,
    current_user: User = Depends(get_current_user)
):
    """تحديث حالة مراجعة البلاغ من 'بانتظار المراجعة' إلى 'تمت المراجعة'"""
    
    report = await db.reports.find_one({"id": report_id, "is_deleted": False}, {"_id": 0})
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")
    
    # التحقق من الصلاحيات حسب المشروع
    report_project = report.get("project", "")
    
    # المشروع الغربي: فقط محمود هارون يمكنه المراجعة
    if report_project == "مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط":
        allowed_usernames = ["mahmoud_haroun", "Eng Mahmoud Haroun"]
        if current_user.username not in allowed_usernames:
            raise HTTPException(status_code=403, detail="فقط المهندس محمود هارون يمكنه مراجعة بلاغات المشروع الغربي")
    
    # المشروع الشمالي والجنوبي: المستخدم الذي أضاف البلاغ يمكنه المراجعة
    elif report_project in ["مشروع إصلاح أعمال المحافظات الشمالية - القطاع الأوسط", 
                             "مشروع إصلاح أعمال المحافظات الجنوبية - القطاع الأوسط"]:
        # المستخدم الذي أضاف البلاغ أو Admin
        report_creator = report.get("created_by", "")
        if current_user.role != "admin" and current_user.id != report_creator and current_user.username != report_creator:
            raise HTTPException(status_code=403, detail="فقط المستخدم الذي أضاف البلاغ يمكنه المراجعة")
    
    # مشروع آخر أو غير محدد: المستخدم الذي أضافه يمكنه المراجعة
    else:
        report_creator = report.get("created_by", "")
        if current_user.role != "admin" and current_user.id != report_creator and current_user.username != report_creator:
            raise HTTPException(status_code=403, detail="فقط المستخدم الذي أضاف البلاغ يمكنه المراجعة")
    
    # تحديث حالة المراجعة
    new_status = "تمت المراجعة" if report.get("review_status") == "بانتظار المراجعة" else "بانتظار المراجعة"
    
    await db.reports.update_one(
        {"id": report_id},
        {
            "$set": {
                "review_status": new_status,
                "reviewed_by": current_user.id if new_status == "تمت المراجعة" else None,
                "reviewed_at": datetime.now(timezone.utc).isoformat() if new_status == "تمت المراجعة" else None
            }
        }
    )
    
    return {"message": "تم تحديث حالة المراجعة بنجاح", "review_status": new_status}


@api_router.delete("/reports/{report_id}/images/{image_index}")
async def delete_report_image(
    report_id: str, 
    image_index: int,
    current_user: User = Depends(get_current_user)
):
    """حذف صورة معينة من البلاغ"""
    query = {"id": report_id, "is_deleted": False}
    
    # فلترة حسب صلاحيات المشاريع والمحافظات
    if current_user.role != "admin" or len(current_user.projects) > 0:
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
    
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report not found")
    
    images = report_doc.get('images', [])
    if image_index < 0 or image_index >= len(images):
        raise HTTPException(status_code=400, detail="Invalid image index")
    
    # حذف الصورة
    images.pop(image_index)
    
    await db.reports.update_one(
        {"id": report_id},
        {"$set": {"images": images, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    return {"message": "تم حذف الصورة بنجاح"}


@api_router.delete("/reports/{report_id}")
async def delete_report(report_id: str, current_user: User = Depends(get_current_user)):
    """حذف بلاغ (نقله إلى سلة المحذوفات)"""
    # أولاً: احصل على البلاغ
    report_doc = await db.reports.find_one({"id": report_id, "is_deleted": False}, {"_id": 0})
    
    if not report_doc:
        raise HTTPException(status_code=404, detail="Report not found")
    
    # ثانياً: تحقق من الصلاحيات
    has_permission = False
    
    if current_user.role == "admin":
        # Admin يمكنه حذف أي بلاغ
        has_permission = True
    elif current_user.can_create_subusers:
        # Level 2 يمكنه حذف أي بلاغ
        has_permission = True
    else:
        # Level 3 وغيره: تحقق من المحافظات والمشاريع
        report_governorate = report_doc.get('governorate')
        report_project = report_doc.get('project')
        
        # تحقق من المحافظة
        if current_user.governorates and report_governorate in current_user.governorates:
            has_permission = True
        
        # تحقق من المشروع
        if current_user.projects and report_project in current_user.projects:
            has_permission = True
    
    if not has_permission:
        raise HTTPException(status_code=403, detail="You don't have permission to delete this report")
    
    # ثالثاً: حذف البلاغ (نقله إلى سلة المحذوفات)
    result = await db.reports.update_one(
        {"id": report_id},
        {"$set": {
            "is_deleted": True,
            "deleted_at": datetime.now(timezone.utc).isoformat(),
            "deleted_by": current_user.id
        }}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=500, detail="Failed to delete report")
    
    # ⚡ مسح الـ cache لتحديث الإحصائيات
    global stats_cache
    stats_cache.clear()
    
    return {"message": "تم نقل البلاغ إلى سلة المحذوفات بنجاح"}


# ============= TRASH =============

@api_router.get("/reports-trash", response_model=List[ReportResponse])
async def get_deleted_reports(current_user: User = Depends(get_current_user)):
    """
    صلاحيات عرض البلاغات المحذوفة:
    - Admin: يرى الكل
    - Level 2: يرى الكل
    - Level 3 مع جميع المحافظات: يرى الكل
    - Level 3 عادي: يرى محافظاته + ما حذفه
    """
    query = {"is_deleted": True}
    
    # Admin يرى كل شيء
    if current_user.role == "admin":
        pass
    
    # Level 2 (can_create_subusers وبدون محافظات محددة)
    elif current_user.can_create_subusers and (not current_user.governorates or len(current_user.governorates) == 0):
        pass
    
    # Level 3 وغيره
    else:
        or_conditions = []
        
        # دائماً: البلاغات التي حذفها المستخدم نفسه
        or_conditions.append({"deleted_by": current_user.id})
        
        # البلاغات في محافظات المستخدم
        if current_user.governorates and len(current_user.governorates) > 0:
            or_conditions.append({"governorate": {"$in": current_user.governorates}})
        
        # تطبيق الشروط
        if or_conditions:
            query["$or"] = or_conditions
        else:
            query["deleted_by"] = current_user.id
    
    reports = await db.reports.find(query, {"_id": 0}).sort("deleted_at", -1).to_list(1000)
    
    # جلب أسماء المستخدمين الذين حذفوا البلاغات
    deleted_by_ids = [r.get('deleted_by') for r in reports if r.get('deleted_by')]
    deleted_by_users = {}
    if deleted_by_ids:
        users = await db.users.find(
            {'id': {'$in': list(set(deleted_by_ids))}},
            {'_id': 0, 'id': 1, 'full_name': 1}
        ).to_list(1000)
        deleted_by_users = {u['id']: u.get('full_name', 'غير معروف') for u in users}
    
    for report in reports:
        if isinstance(report.get('report_date'), str):
            report['report_date'] = datetime.fromisoformat(report['report_date'])
        if isinstance(report.get('created_at'), str):
            report['created_at'] = datetime.fromisoformat(report['created_at'])
        if isinstance(report.get('added_at'), str):
            report['added_at'] = datetime.fromisoformat(report['added_at'])
        elif not report.get('added_at'):
            # للبلاغات القديمة التي لا تحتوي على added_at، استخدم created_at
            report['added_at'] = report.get('created_at')
        if isinstance(report.get('updated_at'), str):
            report['updated_at'] = datetime.fromisoformat(report['updated_at'])
        if report.get('deleted_at') and isinstance(report['deleted_at'], str):
            report['deleted_at'] = datetime.fromisoformat(report['deleted_at'])
        # إضافة اسم من حذف البلاغ
        if report.get('deleted_by'):
            report['deleted_by_name'] = deleted_by_users.get(report['deleted_by'], 'غير معروف')
        else:
            report['deleted_by_name'] = 'غير معروف'
        # Ensure closed_at field exists (for backward compatibility)
        if 'closed_at' not in report:
            report['closed_at'] = None
        elif report.get('closed_at') and isinstance(report['closed_at'], str):
            report['closed_at'] = datetime.fromisoformat(report['closed_at'])
        # Ensure project field exists (for backward compatibility)
        if 'project' not in report:
            report['project'] = 'مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط'
        # Ensure new fields exist (for backward compatibility)
        if 'latitude' not in report:
            report['latitude'] = None
        if 'longitude' not in report:
            report['longitude'] = None
        if 'asphalt_license_issued' not in report:
            report['asphalt_license_issued'] = False
        # Ensure report_date exists
        if 'report_date' not in report or not report['report_date']:
            report['report_date'] = datetime.now(timezone.utc)
        # Ensure license_number exists
        if 'license_number' not in report:
            report['license_number'] = ''
        # Ensure other required fields
        if 'status' not in report:
            report['status'] = 'معلقة'
        if 'governorate' not in report:
            report['governorate'] = ''
        if 'report_type' not in report:
            report['report_type'] = 'بلاغ عام'
    
    return [ReportResponse(**report) for report in reports]


@api_router.post("/reports-trash/{report_id}/restore")
async def restore_report(report_id: str, current_user: User = Depends(get_current_user)):
    query = {"id": report_id, "is_deleted": True}
    
    # فلترة حسب صلاحيات المحافظات (إلا إذا كان admin بدون محافظات محددة)
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Deleted report not found")
    
    await db.reports.update_one(
        {"id": report_id},
        {"$set": {
            "is_deleted": False,
            "deleted_at": None
        }}
    )
    
    return {"message": "Report restored successfully"}


@api_router.delete("/reports/{report_id}/permanent")
async def permanently_delete_report_v2(report_id: str, current_user: User = Depends(get_current_user)):
    """حذف البلاغ نهائياً من قاعدة البيانات"""
    query = {"id": report_id, "is_deleted": True}
    
    # فلترة حسب صلاحيات المشاريع والمحافظات
    if current_user.role != "admin":
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Deleted report not found or no permission")
    
    # حذف البلاغ نهائياً من قاعدة البيانات
    result = await db.reports.delete_one({"id": report_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Report not found")
    
    return {"message": "تم الحذف النهائي بنجاح"}


@api_router.delete("/reports-trash/{report_id}/permanent")
async def permanently_delete_report(report_id: str, current_user: User = Depends(get_current_user)):
    # التحقق من الصلاحيات: فقط Admin أو Eng Mahmoud Haroun
    if current_user.role != "admin" and current_user.username != "Eng Mahmoud Haroun":
        raise HTTPException(status_code=403, detail="ليس لديك صلاحية الحذف النهائي")
    
    query = {"id": report_id, "is_deleted": True}
    
    # فلترة حسب صلاحيات المشاريع والمحافظات
    if current_user.role != "admin" or len(current_user.projects) > 0:
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
    
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    report_doc = await db.reports.find_one(query, {"_id": 0})
    if not report_doc:
        raise HTTPException(status_code=404, detail="Deleted report not found")
    
    # نقل البلاغ إلى مجموعة الحذف النهائي
    permanently_deleted_report = {
        **report_doc,
        "permanently_deleted": True,
        "permanently_deleted_at": datetime.now(timezone.utc).isoformat(),
        "permanently_deleted_by": current_user.id
    }
    
    await db.permanently_deleted_reports.insert_one(permanently_deleted_report)
    
    # حذف البلاغ من المجموعة الأساسية
    await db.reports.delete_one({"id": report_id})
    
    return {"message": "تم الحذف النهائي بنجاح"}


@api_router.get("/reports-permanently-deleted")
async def get_permanently_deleted_reports(current_user: User = Depends(get_current_admin_user)):
    """الحصول على سجل البلاغات المحذوفة نهائياً"""
    query = {}
    
    # فلترة حسب صلاحيات المشاريع والمحافظات
    if current_user.role != "admin" or len(current_user.projects) > 0:
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
    
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    reports = await db.permanently_deleted_reports.find(query, {"_id": 0}).sort("permanently_deleted_at", -1).to_list(1000)
    
    # الحصول على معلومات المستخدمين الذين قاموا بالحذف
    for report in reports:
        if report.get('permanently_deleted_by'):
            user = await db.users.find_one({"id": report['permanently_deleted_by']}, {"_id": 0, "full_name": 1})
            report['permanently_deleted_by_name'] = user.get('full_name') if user else 'غير معروف'
        else:
            report['permanently_deleted_by_name'] = 'غير معروف'
    
    return reports


@api_router.get("/reports/check-duplicate")
async def check_duplicate_report(
    report_number: str = Query(...),
    project: str = Query(None),
    license_number: str = Query(None),
    report_type: str = Query(None),
    current_user: User = Depends(get_current_user)
):
    """فحص وجود بلاغ مكرر - يفحص رقم البلاغ + المشروع + رقم الرخصة + نوع البلاغ"""
    query = {
        "report_number": report_number,
        "is_deleted": False
    }
    
    # إضافة فلاتر إضافية إذا كانت موجودة
    if project:
        query["project"] = project
    if license_number:
        query["license_number"] = license_number
    if report_type:
        query["report_type"] = report_type
    
    existing = await db.reports.find_one(query)
    
    return {
        "exists": existing is not None,
        "duplicate_info": {
            "report_number": existing.get("report_number") if existing else None,
            "governorate": existing.get("governorate") if existing else None,
            "status": existing.get("status") if existing else None
        } if existing else None
    }


@api_router.post("/reports/bulk-delete")
async def bulk_delete_reports(
    data: dict,
    current_user: User = Depends(get_current_user)
):
    """حذف عدة بلاغات دفعة واحدة"""
    ids = data.get('ids', [])
    
    if not ids:
        raise HTTPException(status_code=400, detail="No report IDs provided")
    
    result = await db.reports.delete_many({"id": {"$in": ids}})
    
    return {
        "message": f"تم حذف {result.deleted_count} بلاغ بنجاح",
        "deleted_count": result.deleted_count
    }


# ============= EXPORT =============


@api_router.get("/dashboard-stats")
async def get_dashboard_stats(
    current_user: User = Depends(get_current_user)
):
    """الحصول على إحصائيات لوحة التحكم"""
    query = {"is_deleted": False}
    
    # قائمة المستخدمين الذين يرون بلاغاتهم فقط تلقائياً
    restricted_users = ["Mohamed Esmat", "ElShazly"]
    
    # التصفية الهرمية: عرض إحصائيات تقارير المستخدم + المستخدمين الفرعيين
    if current_user.role != "admin":
        # تصفية حسب صلاحيات المشاريع إذا كانت محددة
        if current_user.projects:
            query["project"] = {"$in": current_user.projects}
        
        # تصفية حسب صلاحيات المحافظات إذا كانت محددة
        if current_user.governorates:
            query["governorate"] = {"$in": current_user.governorates}
            
            # فقط محمد عصمت والشاذلي يرون إحصائيات بلاغاتهم فقط
            if current_user.username in restricted_users:
                query["$or"] = [
                    {"created_by": current_user.id},
                    {"created_by": current_user.username}
                ]
    
    # إحصائيات عامة
    total_reports = await db.reports.count_documents(query)
    
    # إحصائيات حسب النوع والحالة
    fixed_asphalt = await db.reports.count_documents({
        **query,
        "report_type": "أسفلت",
        "status": "تم الإصلاح"
    })
    
    fixed_dirt = await db.reports.count_documents({
        **query,
        "report_type": "ترابي",
        "status": "تم الإصلاح"
    })
    
    fixed_tiles = await db.reports.count_documents({
        **query,
        "report_type": "بلاط",
        "status": "تم الإصلاح"
    })
    
    return {
        "total_reports": total_reports,
        "fixed_asphalt": fixed_asphalt,
        "fixed_dirt": fixed_dirt,
        "fixed_tiles": fixed_tiles
    }


@api_router.post("/reports/export-selected/excel")
async def export_selected_reports_excel(
    request: dict,
    current_user: User = Depends(get_current_user)
):
    """تصدير بلاغات محددة إلى Excel"""
    from openpyxl import Workbook
    from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
    from io import BytesIO
    
    # الحصول على report_ids من request body
    report_ids = request.get('report_ids', [])
    project_filter = request.get('project')  # إضافة فلتر المشروع من Frontend
    
    if not report_ids:
        raise HTTPException(status_code=400, detail="No report IDs provided")
    
    # جلب البلاغات المحددة
    query = {
        "id": {"$in": report_ids},
        "is_deleted": False
    }
    
    # تطبيق الصلاحيات
    if current_user.role != "admin":
        if current_user.projects:
            query["project"] = {"$in": current_user.projects}
        if current_user.governorates:
            query["governorate"] = {"$in": current_user.governorates}
    
    # تطبيق فلتر المشروع إذا تم إرساله (حتى للـ admin)
    if project_filter:
        query["project"] = project_filter
    
    reports = await db.reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(5000)
    
    wb = Workbook()
    ws = wb.active
    ws.title = "البلاغات المحددة"
    
    headers = [
        "رقم", "المحافظة", "المشروع", "رقم البلاغ", "رقم الرخصة",
        "الحالة", "نوع البلاغ", "العمق (سم)", "القطر (ملم)",
        "اسم المقاول", "خط العرض", "خط الطول", "رخصة أسفلت",
        "الملاحظات", "تاريخ الإنشاء", "تاريخ الإغلاق", "عدد الصور", "أنشأ بواسطة"
    ]
    
    # تنسيق الرأس
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=1, column=col, value=header)
        cell.font = Font(bold=True, size=12, color="FFFFFF")
        cell.fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = Border(
            left=Side(style='thin', color='000000'),
            right=Side(style='thin', color='000000'),
            top=Side(style='thin', color='000000'),
            bottom=Side(style='thin', color='000000')
        )
    
    column_widths = [6, 15, 35, 15, 15, 18, 12, 12, 12, 25, 12, 12, 12, 30, 18, 18, 10, 20]
    for idx, width in enumerate(column_widths, 1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = width
    
    # البيانات
    for row_idx, report in enumerate(reports, 2):
        created_at = report.get('created_at')
        if isinstance(created_at, str):
            created_at = datetime.fromisoformat(created_at)
        elif not isinstance(created_at, datetime):
            created_at = None
        
        closed_at = report.get('closed_at')
        if isinstance(closed_at, str):
            closed_at = datetime.fromisoformat(closed_at)
        elif not isinstance(closed_at, datetime):
            closed_at = None
        
        images_count = len(report.get('images', []))
        
        row_data = [
            row_idx - 1,
            report.get('governorate', ''),
            report.get('project', ''),
            report.get('report_number', ''),
            report.get('license_number', ''),
            report.get('status', ''),
            report.get('report_type', ''),
            report.get('depth_meters', ''),
            report.get('diameter_mm', ''),
            report.get('contractor', ''),
            report.get('latitude', ''),
            report.get('longitude', ''),
            'نعم' if report.get('asphalt_license_issued') else 'لا',
            report.get('notes', ''),
            created_at.strftime('%Y-%m-%d %H:%M') if created_at else '',
            closed_at.strftime('%Y-%m-%d %H:%M') if closed_at else '',
            images_count,
            report.get('created_by_name', '')
        ]
        
        for col_idx, value in enumerate(row_data, 1):
            cell = ws.cell(row=row_idx, column=col_idx, value=value)
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = Border(
                left=Side(style='thin', color='CCCCCC'),
                right=Side(style='thin', color='CCCCCC'),
                top=Side(style='thin', color='CCCCCC'),
                bottom=Side(style='thin', color='CCCCCC')
            )
    
    output = BytesIO()
    wb.save(output)
    output.seek(0)
    
    filename = f"selected_reports_{len(reports)}.xlsx"
    
    return Response(
        content=output.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@api_router.post("/reports/export-selected/pdf")
async def export_selected_reports_pdf(
    request: dict,
    current_user: User = Depends(get_current_user)
):
    """تصدير بلاغات محددة إلى PDF بدعم كامل للعربية"""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from io import BytesIO
    from arabic_reshaper import reshape
    from bidi.algorithm import get_display
    
    # الحصول على report_ids من request body
    report_ids = request.get('report_ids', [])
    project_filter = request.get('project')  # إضافة فلتر المشروع من Frontend
    
    if not report_ids:
        raise HTTPException(status_code=400, detail="No report IDs provided")
    
    # جلب البلاغات المحددة
    query = {
        "id": {"$in": report_ids},
        "is_deleted": False
    }
    
    # تطبيق الصلاحيات
    if current_user.role != "admin":
        if current_user.projects:
            query["project"] = {"$in": current_user.projects}
        if current_user.governorates:
            query["governorate"] = {"$in": current_user.governorates}
    
    # تطبيق فلتر المشروع إذا تم إرساله (حتى للـ admin)
    if project_filter:
        query["project"] = project_filter
    
    # جلب البلاغات بدون حد (None) لدعم أي عدد من البلاغات
    reports = await db.reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    # دالة لاختصار اسم المشروع
    def shorten_project_name(project_name):
        if not project_name:
            return ''
        if 'الغربية' in project_name:
            return 'مشروع المحافظات الغربية'
        elif 'الشمالية' in project_name:
            return 'مشروع المحافظات الشمالية'
        elif 'الجنوبية' in project_name:
            return 'مشروع المحافظات الجنوبية'
        return project_name
    
    # دالة لتحويل النص العربي بدون تقطيع
    def arabic_text(text):
        if not text:
            return ''
        if not isinstance(text, str):
            text = str(text)
        try:
            # ⚡ معالجة محسّنة للعربية مع الفواصل والأرقام
            # استخدام configuration محسّن
            reshaped = reshape(text, language='Arabic')
            bidi_text = get_display(reshaped, base_dir='R')  # Right-to-Left
            return bidi_text
        except Exception as e:
            # في حالة الخطأ، محاولة بدون language parameter
            try:
                reshaped = reshape(text)
                return get_display(reshaped)
            except:
                return text
    
    # إنشاء PDF
    buffer = BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=landscape(A4), rightMargin=20, leftMargin=20, topMargin=30, bottomMargin=30)
    elements = []
    
    # تسجيل خط عربي (استخدام DejaVu Sans الذي يدعم العربية)
    try:
        pdfmetrics.registerFont(TTFont('Arabic', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
        font_name = 'Arabic'
    except:
        font_name = 'Helvetica'
    
    # إضافة عنوان "تقرير البلاغات" في أعلى الصفحة
    from reportlab.platypus import Paragraph
    from reportlab.lib.styles import ParagraphStyle
    from reportlab.lib.enums import TA_CENTER
    
    title_style = ParagraphStyle(
        'TitleStyle',
        fontName=font_name,
        fontSize=14,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#366092'),
        spaceAfter=15
    )
    title_text = arabic_text("تقرير البلاغات")
    title = Paragraph(title_text, title_style)
    elements.append(title)
    
    # الرأس - 11 عمود (مع العمق والقطر) - معكوسة من اليمين لليسار
    headers = [
        "رقم", "المحافظة", "المشروع", "رقم البلاغ", "رقم الرخصة",
        "الحالة", "نوع البلاغ", "العمق", "القطر", "المقاول", "تاريخ الإنشاء"
    ]
    
    # عكس ترتيب الأعمدة لتبدأ من اليمين (RTL)
    headers_reversed = headers[::-1]
    data = [[arabic_text(h) for h in headers_reversed]]
    
    # البيانات
    for idx, report in enumerate(reports, 1):
        created_at = report.get('created_at')
        if isinstance(created_at, str):
            created_at = datetime.fromisoformat(created_at)
        date_str = created_at.strftime('%Y-%m-%d') if created_at else ''
        
        # تكوين الإحداثيات
        lat = report.get('latitude', '')
        lng = report.get('longitude', '')
        coordinates = f"{lat}, {lng}" if lat and lng else ''
        
        # إضافة CCB- لرقم البلاغ إذا لم يكن موجوداً
        report_num = report.get('report_number') or ''
        if report_num and not str(report_num).startswith('CCB-'):
            report_num = f"CCB-{report_num}"
        
        # جلب قيم العمق والقطر
        depth_val = report.get('depth_meters', '')
        diameter_val = report.get('diameter_mm', '')
        depth_str = str(depth_val) if depth_val else '-'
        diameter_str = str(diameter_val) if diameter_val else '-'
        
        # ترتيب الصف من اليمين لليسار مباشرة (بدون عكس النصوص الإنجليزية)
        # معالجة رقم الرخصة - إذا كان فارغ نعرض "لم يتم إصدار رخصة"
        license_num = report.get('license_number') or ''
        if not license_num or license_num.strip() == '':
            license_num = 'لم يتم إصدار رخصة'
        
        row = [
            date_str,  # تاريخ الإنشاء - يمين
            arabic_text(report.get('contractor') or ''),  # المقاول
            diameter_str,  # القطر بالملليمتر
            depth_str,  # العمق بالمتر
            arabic_text(report.get('report_type') or ''),  # نوع البلاغ
            arabic_text(report.get('status') or ''),  # الحالة
            arabic_text(license_num),  # رقم الرخصة
            report_num,  # رقم البلاغ مع CCB- (بدون عكس)
            arabic_text(shorten_project_name(report.get('project') or '')),  # المشروع
            arabic_text(report.get('governorate') or ''),  # المحافظة
            str(idx)  # رقم - يسار
        ]
        data.append(row)
    
    # إنشاء الجدول - 11 عمود متوازن ضمن عرض الصفحة landscape A4 (802 points)
    # العروض بالـ points (معكوسة من اليمين لليسار): تاريخ، مقاول، قطر، عمق، نوع، حالة، رقم رخصة، رقم بلاغ، مشروع، محافظة، رقم
    # تعديل: توسيع الحالة (70→85)، تضييق رقم الرخصة (90→75)
    # المجموع: 65+75+50+50+65+85+75+85+105+60+28 = 743 points (ضمن 802)
    col_widths = [65, 75, 50, 50, 65, 85, 75, 85, 105, 60, 28]
    table = Table(data, colWidths=col_widths, repeatRows=1)
    table.setStyle(TableStyle([
        # تنسيق الرأس
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('FONTNAME', (0, 0), (-1, -1), font_name),
        ('FONTSIZE', (0, 0), (-1, 0), 7),
        ('FONTSIZE', (0, 1), (-1, -1), 6.5),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
        ('TOPPADDING', (0, 0), (-1, 0), 10),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 6),
        ('TOPPADDING', (0, 1), (-1, -1), 6),
        # تنسيق البيانات
        ('BACKGROUND', (0, 1), (-1, -1), colors.white),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.HexColor('#f0f0f0')]),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.grey),
        ('BOX', (0, 0), (-1, -1), 1, colors.black),
    ]))
    
    elements.append(table)
    doc.build(elements)
    
    buffer.seek(0)
    filename = f"selected_reports_{len(reports)}.pdf"
    
    return Response(
        content=buffer.getvalue(),
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"}
    )


@api_router.get("/reports/export/excel")
async def export_reports_excel(
    search: Optional[str] = Query(None),
    governorate: Optional[str] = Query(None),
    project: Optional[str] = Query(None),
    contractor: Optional[str] = Query(None),
    report_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    license_status: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    created_by: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    query = {"is_deleted": False}
    
    # التصفية الهرمية: عرض تقارير المستخدم + المستخدمين الفرعيين
    if current_user.role != "admin":
        # تصفية حسب صلاحيات المشاريع إذا كانت محددة
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
        
        # تصفية حسب صلاحيات المحافظات إذا كانت محددة
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
        
        # ✅ فلترة حسب created_by فقط للمستخدمين المحددين (محمد عصمت والشاذلي)
        # المستخدمون الآخرون (مثل محمود هارون) يرون جميع البلاغات في محافظاتهم
        restricted_users = ["Mohamed Esmat", "ElShazly", "mohamed_esmat", "elshazly"]
        
        if current_user.username in restricted_users or current_user.full_name in restricted_users:
            # جلب المستخدم الحالي + المستخدمين الفرعيين التابعين له
            sub_users = await db.users.find(
                {"parent_user_id": current_user.id},
                {"_id": 0, "id": 1}
            ).to_list(100)
            
            allowed_user_ids = [current_user.id] + [u['id'] for u in sub_users]
            query["created_by"] = {"$in": allowed_user_ids}
    
    if search:
        query["$or"] = [
            {"report_number": {"$regex": search, "$options": "i"}},
            {"license_number": {"$regex": search, "$options": "i"}}
        ]
    
    if governorate:
        query["governorate"] = governorate
    
    if project:
        query["project"] = project
    
    if contractor:
        query["contractor"] = contractor
    
    if report_type:
        query["report_type"] = report_type
    
    if status:
        query["status"] = status
    
    # فلتر حسب المستخدم (للـ Admin ومستوى 2 ومحمود هارون ومدحت)
    if created_by:
        # البحث بـ username أو user_id
        if "$and" in query:
            # إذا كان هناك $and موجود، نضيف شرط جديد
            query["$and"].append({
                "$or": [
                    {"created_by": created_by},
                    {"created_by": {"$regex": created_by, "$options": "i"}}
                ]
            })
        else:
            # إذا لم يكن هناك $and، نستخدم created_by مباشرة
            query["created_by"] = created_by
    
    # فلترة حسب حالة الرخصة أو الحالة
    if license_status == 'status_fixed':
        query["status"] = "تم الإصلاح"
    elif license_status == 'status_asphalt':
        query["status"] = "تم الإصلاح-ومتبقي الأسفلت"
    elif license_status == 'review_pending':
        query["review_status"] = "بانتظار المراجعة"
    elif license_status == 'license_issued':
        query["license_number"] = {"$ne": "لم يتم إصدار رخصة", "$nin": [None, ""]}
    elif license_status == 'license_not_issued':
        query["$or"] = [
            {"license_number": "لم يتم إصدار رخصة"},
            {"license_number": None},
            {"license_number": ""}
        ]
    
    # فلترة بتاريخ استلام البلاغ (created_at) - يدعم string و datetime
    if date_from or date_to:
        from datetime import datetime as dt, timedelta
        
        try:
            if date_from and date_to:
                # كلا التاريخين موجودان
                date_from_obj = dt.fromisoformat(date_from)
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                
                # فلتر يدعم string و datetime
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00", "$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$gte": date_from_obj, "$lt": next_day}}
                    ]
                }
            elif date_from:
                date_from_obj = dt.fromisoformat(date_from)
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00"}},
                        {"created_at": {"$gte": date_from_obj}}
                    ]
                }
            elif date_to:
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                date_filter = {
                    "$or": [
                        {"created_at": {"$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$lt": next_day}}
                    ]
                }
            
            # إضافة فلتر التاريخ للـ query
            if "$and" in query:
                query["$and"].append(date_filter)
            elif "$or" in query:
                query = {"$and": [{"$or": query.pop("$or")}, date_filter]}
            else:
                if "$or" in date_filter:
                    query["$and"] = [date_filter]
                else:
                    query.update(date_filter)
        except Exception as e:
            print(f"Date filter error: {e}")
    
    # جلب البلاغات بدون حد (None) لدعم أي عدد من البلاغات
    reports = await db.reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    wb = Workbook()
    ws = wb.active
    ws.title = "تقارير البلاغات"
    
    # ⚡ إضافة عنوان رئيسي ديناميكي حسب الفلتر
    # استخراج الشهر من date_from إذا كان موجوداً
    month_text = ""
    if date_from:
        try:
            date_obj = datetime.fromisoformat(date_from.replace('Z', '+00:00'))
            month_num = date_obj.month
            # أسماء الأشهر بالعربية
            months_ar = ["", "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", 
                        "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
            month_text = f" شهر {months_ar[month_num]}"
        except:
            pass
    
    # بناء العنوان
    if governorate and month_text:
        title = f"بلاغات محافظة {governorate} -{month_text}"
    elif governorate:
        title = f"بلاغات محافظة {governorate}"
    elif project and month_text:
        # اختصار اسم المشروع
        short_proj = project
        if 'الغربية' in project:
            short_proj = 'مشروع المحافظات الغربية'
        elif 'الشمالية' in project:
            short_proj = 'مشروع المحافظات الشمالية'
        title = f"بلاغات {short_proj} -{month_text}"
    elif month_text:
        title = f"البلاغات -{month_text}"
    else:
        title = "تقرير البلاغات"
    
    # دمج الخلايا للعنوان
    ws.merge_cells('A1:S1')
    title_cell = ws['A1']
    title_cell.value = title
    title_cell.font = Font(bold=True, size=16, color="FFFFFF")
    title_cell.fill = PatternFill(start_color="1F4E78", end_color="1F4E78", fill_type="solid")
    title_cell.alignment = Alignment(horizontal="center", vertical="center")
    title_cell.border = Border(
        left=Side(style='thick', color='000000'),
        right=Side(style='thick', color='000000'),
        top=Side(style='thick', color='000000'),
        bottom=Side(style='thick', color='000000')
    )
    ws.row_dimensions[1].height = 30
    
    headers = [
        "رقم", "المحافظة", "المشروع", "رقم البلاغ", "رقم الرخصة",
        "الحالة", "نوع البلاغ", "العمق (سم)", "القطر (ملم)",
        "اسم المقاول", "خط العرض", "خط الطول", "رخصة أسفلت",
        "الملاحظات", "تاريخ الإنشاء", "تاريخ الإغلاق", "عدد الصور", "أنشأ بواسطة"
    ]
    
    # تنسيق الرأس (السطر الثاني)
    for col, header in enumerate(headers, 1):
        cell = ws.cell(row=2, column=col, value=header)
        cell.font = Font(bold=True, size=12, color="FFFFFF")
        cell.fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        cell.alignment = Alignment(horizontal="center", vertical="center")
        cell.border = Border(
            left=Side(style='thin', color='000000'),
            right=Side(style='thin', color='000000'),
            top=Side(style='thin', color='000000'),
            bottom=Side(style='thin', color='000000')
        )
    
    # ضبط عرض الأعمدة
    column_widths = [6, 15, 35, 15, 15, 18, 12, 12, 12, 25, 12, 12, 12, 30, 18, 18, 10, 20]
    for idx, width in enumerate(column_widths, 1):
        ws.column_dimensions[ws.cell(row=2, column=idx).column_letter].width = width
    
    # البيانات (تبدأ من السطر 3)
    for row_idx, report in enumerate(reports, 3):
        created_at = report.get('created_at')
        if isinstance(created_at, str):
            created_at = datetime.fromisoformat(created_at)
        elif not isinstance(created_at, datetime):
            created_at = None
        
        closed_at = report.get('closed_at')
        if isinstance(closed_at, str):
            closed_at = datetime.fromisoformat(closed_at)
        elif not isinstance(closed_at, datetime):
            closed_at = None
        
        images_count = len(report.get('images', []))
        
        row_data = [
            row_idx - 2,  # رقم تسلسلي يبدأ من 1 (row_idx يبدأ من 3، فنطرح 2)
            report.get('governorate', ''),
            report.get('project', ''),
            report.get('report_number', ''),
            report.get('license_number', ''),
            report.get('status', ''),
            report.get('report_type', ''),
            report.get('depth_meters', ''),
            report.get('diameter_mm', ''),
            report.get('contractor', ''),
            report.get('latitude', ''),
            report.get('longitude', ''),
            'نعم' if report.get('asphalt_license_issued') else 'لا',
            report.get('notes', ''),  # الملاحظات
            created_at.strftime('%Y-%m-%d %H:%M') if created_at else '',
            closed_at.strftime('%Y-%m-%d %H:%M') if closed_at else '',
            images_count,
            report.get('created_by_name', '')
        ]
        
        for col_idx, value in enumerate(row_data, 1):
            cell = ws.cell(row=row_idx, column=col_idx, value=value)
            cell.alignment = Alignment(horizontal="center", vertical="center")
            cell.border = Border(
                left=Side(style='thin', color='CCCCCC'),
                right=Side(style='thin', color='CCCCCC'),
                top=Side(style='thin', color='CCCCCC'),
                bottom=Side(style='thin', color='CCCCCC')
            )
            
            # تلوين الصفوف بالتناوب
            if row_idx % 2 == 0:
                cell.fill = PatternFill(start_color="F0F0F0", end_color="F0F0F0", fill_type="solid")
    
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": "attachment; filename=reports.xlsx"}
    )


# ============= TEAM MANAGEMENT =============
@api_router.get("/team-members", response_model=List[TeamMemberResponse])
async def get_team_members(
    current_user: User = Depends(get_current_user),
    project: Optional[str] = Query(None, description="تصفية حسب المشروع")
):
    # بناء query حسب دور المستخدم
    query = {}
    
    # Admin (بيت الخبرة) - يرى جميع فرق العمل
    if current_user.role == 'admin':
        # إذا تم اختيار مشروع محدد، فلتر حسبه
        if project:
            query['project'] = project
        # وإلا، يرى الجميع (query فارغ)
    else:
        # باقي المستخدمين - يرون فقط فريق عملهم حسب مشاريعهم
        if current_user.projects and len(current_user.projects) > 0:
            if len(current_user.projects) == 1:
                query['project'] = current_user.projects[0]
            else:
                query['project'] = {'$in': current_user.projects}
        else:
            # إذا لم يكن لديه مشاريع، لا يرى شيء
            return []
    
    members = await db.team_members.find(query, {"_id": 0}).to_list(1000)
    
    for member in members:
        if isinstance(member.get('created_at'), str):
            member['created_at'] = datetime.fromisoformat(member['created_at'])
        if 'created_by' not in member:
            member['created_by'] = None
    
    return [TeamMemberResponse(**member) for member in members]


@api_router.post("/team-members", response_model=TeamMemberResponse)
async def add_team_member(member_data: dict, current_user: User = Depends(get_current_user)):
    member = TeamMember(**member_data, created_by=current_user.id)
    
    doc = member.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.team_members.insert_one(doc)
    
    return TeamMemberResponse(**member.model_dump())


@api_router.put("/team-members/{member_id}")
async def update_team_member(
    member_id: str,
    member_data: dict,
    current_user: User = Depends(get_current_user)
):
    """تحديث بيانات عضو الفريق"""
    update_data = {}
    
    if 'name' in member_data:
        update_data['name'] = member_data['name']
    if 'phone' in member_data:
        update_data['phone'] = member_data['phone']
    if 'position' in member_data:
        update_data['position'] = member_data['position']
    if 'project' in member_data:
        update_data['project'] = member_data['project']
    
    if not update_data:
        raise HTTPException(status_code=400, detail="لا توجد بيانات للتحديث")
    
    result = await db.team_members.update_one(
        {"id": member_id},
        {"$set": update_data}
    )
    
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="العضو غير موجود")
    
    return {"message": "تم تحديث بيانات العضو بنجاح"}


@api_router.delete("/team-members/{member_id}")
async def delete_team_member(member_id: str, current_user: User = Depends(get_current_user)):
    result = await db.team_members.delete_one({"id": member_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Member not found")
    
    return {"message": "تم حذف العضو بنجاح"}


# ============= CONTRACTORS ROUTES =============

@api_router.get("/contractors", response_model=List[ContractorResponse])
async def get_contractors(
    project: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """جلب قائمة المقاولين، مع إمكانية الفلترة حسب المشروع"""
    query = {}
    
    # فلترة حسب المشروع إذا تم تحديده
    if project:
        query["project"] = project
    
    contractors = await db.contractors.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # تحويل التواريخ
    for contractor in contractors:
        if isinstance(contractor.get('created_at'), str):
            contractor['created_at'] = datetime.fromisoformat(contractor['created_at'])
    
    return [ContractorResponse(**contractor) for contractor in contractors]


@api_router.post("/contractors", response_model=ContractorResponse)
async def create_contractor(
    contractor_data: ContractorCreate,
    current_user: User = Depends(get_current_user)
):
    """إضافة مقاول جديد"""
    # التحقق من عدم وجود مقاول بنفس الاسم في نفس المشروع
    existing = await db.contractors.find_one({
        "name": contractor_data.name,
        "project": contractor_data.project
    })
    
    if existing:
        raise HTTPException(
            status_code=400, 
            detail="يوجد مقاول بنفس الاسم في هذا المشروع"
        )
    
    contractor = Contractor(
        **contractor_data.model_dump(),
        created_by=current_user.id
    )
    
    doc = contractor.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    
    await db.contractors.insert_one(doc)
    
    return ContractorResponse(**contractor.model_dump())


@api_router.put("/contractors/{contractor_id}", response_model=ContractorResponse)
async def update_contractor(
    contractor_id: str,
    contractor_data: ContractorCreate,
    current_user: User = Depends(get_current_user)
):
    """تعديل بيانات مقاول"""
    contractor = await db.contractors.find_one({"id": contractor_id}, {"_id": 0})
    
    if not contractor:
        raise HTTPException(status_code=404, detail="المقاول غير موجود")
    
    # التحقق من عدم تكرار الاسم في نفس المشروع (باستثناء المقاول الحالي)
    existing = await db.contractors.find_one({
        "name": contractor_data.name,
        "project": contractor_data.project,
        "id": {"$ne": contractor_id}
    })
    
    if existing:
        raise HTTPException(
            status_code=400,
            detail="يوجد مقاول آخر بنفس الاسم في هذا المشروع"
        )
    
    update_data = contractor_data.model_dump()
    
    await db.contractors.update_one(
        {"id": contractor_id},
        {"$set": update_data}
    )
    
    # جلب البيانات المحدثة
    updated_contractor = await db.contractors.find_one({"id": contractor_id}, {"_id": 0})
    
    if isinstance(updated_contractor.get('created_at'), str):
        updated_contractor['created_at'] = datetime.fromisoformat(updated_contractor['created_at'])
    
    return ContractorResponse(**updated_contractor)


@api_router.delete("/contractors/{contractor_id}")
async def delete_contractor(
    contractor_id: str,
    current_user: User = Depends(get_current_user)
):
    """حذف مقاول"""
    result = await db.contractors.delete_one({"id": contractor_id})
    
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="المقاول غير موجود")
    
    return {"message": "تم حذف المقاول بنجاح"}


# ============= EXTRACTS (المستخلصات) ENDPOINTS =============

@api_router.get("/extracts", response_model=List[ExtractResponse])
async def get_extracts(
    project: Optional[str] = None,
    current_user: User = Depends(get_current_user)
):
    """الحصول على قائمة المستخلصات مع فلترة حسب المشروع"""
    query = {"is_deleted": False}
    
    # فلترة حسب المشروع إذا تم تحديده
    if project:
        query["project"] = project
    
    # فلترة حسب صلاحيات المستخدم
    # يظهر فقط لـ: admin, level 2, أو المستخدمين الذين لديهم جميع المحافظات
    if current_user.role != "admin":
        # للمستوى الثاني والمستخدمين الذين لديهم جميع المحافظات
        if not current_user.governorates or len(current_user.governorates) == 0:
            # لديه جميع المحافظات - يرى كل شيء
            pass
        else:
            # فلترة حسب المشاريع المخصصة
            if current_user.projects and len(current_user.projects) > 0:
                query["project"] = {"$in": current_user.projects}
    
    extracts = await db.extracts.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    
    # تحويل التواريخ
    for extract in extracts:
        if isinstance(extract.get('created_at'), str):
            extract['created_at'] = datetime.fromisoformat(extract['created_at'])
        if isinstance(extract.get('updated_at'), str):
            extract['updated_at'] = datetime.fromisoformat(extract['updated_at'])
    
    return [ExtractResponse(**extract) for extract in extracts]


@api_router.post("/extracts", response_model=ExtractResponse)
async def create_extract(
    project: str = Form(...),
    month: int = Form(...),
    year: int = Form(...),
    images: List[UploadFile] = File(...),
    current_user: User = Depends(get_current_user)
):
    """إنشاء مستخلص شهري جديد"""
    # التحقق من الشهر
    if month < 1 or month > 12:
        raise HTTPException(status_code=400, detail="الشهر يجب أن يكون بين 1 و 12")
    
    # التحقق من وجود مستخلص آخر لنفس المشروع والشهر والسنة
    existing = await db.extracts.find_one({
        "project": project,
        "month": month,
        "year": year,
        "is_deleted": False
    })
    
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"يوجد مستخلص آخر لمشروع {project} في شهر {month}/{year}"
        )
    
    # معالجة الصور
    image_data = []
    for image in images:
        if image.filename:
            content = await image.read()
            encoded = base64.b64encode(content).decode('utf-8')
            image_data.append(f"data:{image.content_type};base64,{encoded}")
    
    # إنشاء المستخلص
    extract = Extract(
        project=project,
        month=month,
        year=year,
        images=image_data,
        status="pending",
        created_by=current_user.id,
        created_by_name=current_user.full_name
    )
    
    extract_dict = extract.model_dump()
    extract_dict['created_at'] = extract.created_at.isoformat()
    extract_dict['updated_at'] = extract.updated_at.isoformat()
    
    await db.extracts.insert_one(extract_dict)
    
    return ExtractResponse(**extract.model_dump())


@api_router.get("/extracts/{extract_id}", response_model=ExtractResponse)
async def get_extract(
    extract_id: str,
    current_user: User = Depends(get_current_user)
):
    """الحصول على تفاصيل مستخلص محدد"""
    extract = await db.extracts.find_one(
        {"id": extract_id, "is_deleted": False},
        {"_id": 0}
    )
    
    if not extract:
        raise HTTPException(status_code=404, detail="المستخلص غير موجود")
    
    # تحويل التواريخ
    if isinstance(extract.get('created_at'), str):
        extract['created_at'] = datetime.fromisoformat(extract['created_at'])
    if isinstance(extract.get('updated_at'), str):
        extract['updated_at'] = datetime.fromisoformat(extract['updated_at'])
    
    return ExtractResponse(**extract)


@api_router.put("/extracts/{extract_id}", response_model=ExtractResponse)
async def update_extract(
    extract_id: str,
    project: Optional[str] = Form(None),
    month: Optional[int] = Form(None),
    year: Optional[int] = Form(None),
    status: Optional[str] = Form(None),
    images: List[UploadFile] = File(default=[]),
    current_user: User = Depends(get_current_user)
):
    """تحديث مستخلص"""
    extract = await db.extracts.find_one(
        {"id": extract_id, "is_deleted": False},
        {"_id": 0}
    )
    
    if not extract:
        raise HTTPException(status_code=404, detail="المستخلص غير موجود")
    
    update_data = {"updated_at": datetime.now(timezone.utc).isoformat()}
    
    if project is not None:
        update_data["project"] = project
    if month is not None:
        if month < 1 or month > 12:
            raise HTTPException(status_code=400, detail="الشهر يجب أن يكون بين 1 و 12")
        update_data["month"] = month
    if year is not None:
        update_data["year"] = year
    if status is not None:
        update_data["status"] = status
    
    # إضافة صور جديدة
    if images and images[0].filename:
        existing_images = extract.get('images', [])
        new_image_data = []
        for image in images:
            content = await image.read()
            encoded = base64.b64encode(content).decode('utf-8')
            new_image_data.append(f"data:{image.content_type};base64,{encoded}")
        update_data["images"] = existing_images + new_image_data
    
    await db.extracts.update_one(
        {"id": extract_id},
        {"$set": update_data}
    )
    
    # الحصول على البيانات المحدثة
    updated_extract = await db.extracts.find_one(
        {"id": extract_id},
        {"_id": 0}
    )
    
    if isinstance(updated_extract.get('created_at'), str):
        updated_extract['created_at'] = datetime.fromisoformat(updated_extract['created_at'])
    if isinstance(updated_extract.get('updated_at'), str):
        updated_extract['updated_at'] = datetime.fromisoformat(updated_extract['updated_at'])
    
    return ExtractResponse(**updated_extract)


@api_router.delete("/extracts/{extract_id}")
async def delete_extract(
    extract_id: str,
    current_user: User = Depends(get_current_user)
):
    """حذف مستخلص (soft delete)"""
    result = await db.extracts.update_one(
        {"id": extract_id},
        {"$set": {"is_deleted": True}}
    )
    
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="المستخلص غير موجود")
    
    return {"message": "تم حذف المستخلص بنجاح"}


@api_router.get("/reports/export/pdf")
async def export_reports_pdf(
    search: Optional[str] = Query(None),
    governorate: Optional[str] = Query(None),
    project: Optional[str] = Query(None),
    contractor: Optional[str] = Query(None),
    report_type: Optional[str] = Query(None),
    status: Optional[str] = Query(None),
    license_status: Optional[str] = Query(None),
    date_from: Optional[str] = Query(None),
    date_to: Optional[str] = Query(None),
    created_by: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4, landscape
    from reportlab.platypus import SimpleDocTemplate, Table, TableStyle, Paragraph
    from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
    from reportlab.lib.enums import TA_RIGHT, TA_CENTER
    from arabic_reshaper import reshape
    from bidi.algorithm import get_display
    import io
    
    # تسجيل الخط العربي
    arabic_font_path = os.path.join(os.path.dirname(__file__), 'fonts', 'NotoSansArabic-Regular.ttf')
    pdfmetrics.registerFont(TTFont('Arabic', arabic_font_path))
    # تسجيل خط يدعم اللاتينية للأعمدة مثل CCB
    noto_sans_path = os.path.join(os.path.dirname(__file__), 'fonts', 'NotoSans-Regular.ttf')
    if os.path.exists(noto_sans_path):
        pdfmetrics.registerFont(TTFont('NotoSans', noto_sans_path))
    
    query = {"is_deleted": False}
    
    # التصفية الهرمية: عرض تقارير المستخدم + المستخدمين الفرعيين
    if current_user.role != "admin":
        # تصفية حسب صلاحيات المشاريع إذا كانت محددة
        if len(current_user.projects) > 0:
            query["project"] = {"$in": current_user.projects}
        
        # تصفية حسب صلاحيات المحافظات إذا كانت محددة
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
        
        # ✅ فلترة حسب created_by فقط للمستخدمين المحددين (محمد عصمت والشاذلي)
        # المستخدمون الآخرون (مثل محمود هارون) يرون جميع البلاغات في محافظاتهم
        restricted_users = ["Mohamed Esmat", "ElShazly", "mohamed_esmat", "elshazly"]
        
        if current_user.username in restricted_users or current_user.full_name in restricted_users:
            # جلب المستخدم الحالي + المستخدمين الفرعيين التابعين له
            sub_users = await db.users.find(
                {"parent_user_id": current_user.id},
                {"_id": 0, "id": 1}
            ).to_list(100)
            
            allowed_user_ids = [current_user.id] + [u['id'] for u in sub_users]
            query["created_by"] = {"$in": allowed_user_ids}
    
    if search:
        query["$or"] = [
            {"report_number": {"$regex": search, "$options": "i"}},
            {"license_number": {"$regex": search, "$options": "i"}}
        ]
    
    if governorate:
        query["governorate"] = governorate
    
    if project:
        query["project"] = project
    
    if contractor:
        query["contractor"] = contractor
    
    if report_type:
        query["report_type"] = report_type
    
    if status:
        query["status"] = status
    
    # فلتر حسب المستخدم (للـ Admin ومستوى 2 ومحمود هارون ومدحت)
    if created_by:
        # البحث بـ username أو user_id
        if "$and" in query:
            # إذا كان هناك $and موجود، نضيف شرط جديد
            query["$and"].append({
                "$or": [
                    {"created_by": created_by},
                    {"created_by": {"$regex": created_by, "$options": "i"}}
                ]
            })
        else:
            # إذا لم يكن هناك $and، نستخدم created_by مباشرة
            query["created_by"] = created_by
    
    # فلترة حسب حالة الرخصة أو الحالة
    if license_status == 'status_fixed':
        query["status"] = "تم الإصلاح"
    elif license_status == 'status_asphalt':
        query["status"] = "تم الإصلاح-ومتبقي الأسفلت"
    elif license_status == 'review_pending':
        query["review_status"] = "بانتظار المراجعة"
    elif license_status == 'license_issued':
        query["license_number"] = {"$ne": "لم يتم إصدار رخصة", "$nin": [None, ""]}
    elif license_status == 'license_not_issued':
        query["$or"] = [
            {"license_number": "لم يتم إصدار رخصة"},
            {"license_number": None},
            {"license_number": ""}
        ]
    
    # فلترة بتاريخ استلام البلاغ (created_at) - يدعم string و datetime
    if date_from or date_to:
        from datetime import datetime as dt, timedelta
        
        try:
            if date_from and date_to:
                # كلا التاريخين موجودان
                date_from_obj = dt.fromisoformat(date_from)
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                
                # فلتر يدعم string و datetime
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00", "$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$gte": date_from_obj, "$lt": next_day}}
                    ]
                }
            elif date_from:
                date_from_obj = dt.fromisoformat(date_from)
                date_filter = {
                    "$or": [
                        {"created_at": {"$gte": f"{date_from}T00:00:00"}},
                        {"created_at": {"$gte": date_from_obj}}
                    ]
                }
            elif date_to:
                date_to_obj = dt.fromisoformat(date_to)
                next_day = date_to_obj + timedelta(days=1)
                date_filter = {
                    "$or": [
                        {"created_at": {"$lt": next_day.strftime("%Y-%m-%dT00:00:00")}},
                        {"created_at": {"$lt": next_day}}
                    ]
                }
            
            # إضافة فلتر التاريخ للـ query
            if "$and" in query:
                query["$and"].append(date_filter)
            elif "$or" in query:
                query = {"$and": [{"$or": query.pop("$or")}, date_filter]}
            else:
                if "$or" in date_filter:
                    query["$and"] = [date_filter]
                else:
                    query.update(date_filter)
        except Exception as e:
            print(f"Date filter error: {e}")
    
    # جلب البلاغات بدون حد (None) لدعم أي عدد من البلاغات
    reports = await db.reports.find(query, {"_id": 0}).sort("created_at", -1).to_list(None)
    
    output = io.BytesIO()
    doc = SimpleDocTemplate(output, pagesize=landscape(A4), rightMargin=30, leftMargin=30, topMargin=30, bottomMargin=30)
    elements = []
    
    # دالة لاختصار اسم المشروع
    def shorten_project_name(project_name):
        if not project_name:
            return ''
        if 'الغربية' in project_name:
            return 'مشروع المحافظات الغربية'
        elif 'الشمالية' in project_name:
            return 'مشروع المحافظات الشمالية'
        elif 'الجنوبية' in project_name:
            return 'مشروع المحافظات الجنوبية'
        return project_name
    
    # إنشاء العنوان الديناميكي
    title_style = ParagraphStyle(
        'ArabicTitle',
        fontName='Arabic',
        fontSize=16,
        alignment=TA_CENTER,
        textColor=colors.HexColor('#366092')
    )
    
    # إنشاء عنوان ديناميكي حسب الفلاتر والشهر
    # استخراج الشهر من date_from إذا كان موجوداً
    month_text = ""
    if date_from:
        try:
            date_obj = datetime.fromisoformat(date_from.replace('Z', '+00:00'))
            month_num = date_obj.month
            # أسماء الأشهر بالعربية
            months_ar = ["", "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", 
                        "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"]
            month_text = f" - شهر {months_ar[month_num]}"
        except:
            pass
    
    if governorate and project:
        short_project = shorten_project_name(project)
        title_text = reshape(f"بلاغات {governorate} - {short_project}{month_text}")
    elif governorate:
        title_text = reshape(f"بلاغات محافظة {governorate}{month_text}")
    elif project:
        short_project = shorten_project_name(project)
        title_text = reshape(f"بلاغات {short_project}{month_text}")
    elif month_text:
        title_text = reshape(f"البلاغات{month_text}")
    else:
        title_text = reshape("تقرير البلاغات")
    
    title_text = get_display(title_text)
    title = Paragraph(title_text, title_style)
    elements.append(title)
    elements.append(Paragraph("<br/><br/>", title_style))
    
    # إعداد البيانات - 11 عمود (مع العمق والقطر)
    headers = [
        "رقم", "المحافظة", "المشروع", "رقم البلاغ", "رقم الرخصة",
        "الحالة", "نوع البلاغ", "العمق", "القطر", "المقاول", "تاريخ الإنشاء"
    ]
    
    # عكس ترتيب الأعمدة لتبدأ من اليمين (RTL)
    headers_reversed = headers[::-1]
    
    # معالجة العناوين - الطريقة الأصلية البسيطة التي كانت تعمل
    processed_headers = []
    for header in headers_reversed:
        reshaped = reshape(header)  # بدون parameters
        bidi_text = get_display(reshaped)  # بدون parameters
        processed_headers.append(bidi_text)
    
    data = [processed_headers]
    
    # معالجة البيانات
    for idx, report in enumerate(reports, 1):
        created_at = report.get('created_at')
        if isinstance(created_at, str):
            created_at = datetime.fromisoformat(created_at)
        elif isinstance(created_at, datetime):
            pass
        else:
            created_at = None
        
        # تكوين الإحداثيات
        lat = report.get('latitude', '')
        lng = report.get('longitude', '')
        coordinates = f"{lat}, {lng}" if lat and lng else ''
        
        # إضافة CCB- لرقم البلاغ إذا لم يكن موجوداً
        report_num = report.get('report_number', '')
        if report_num and not str(report_num).startswith('CCB-'):
            report_num = f"CCB-{report_num}"
        
        # جلب قيم العمق والقطر
        depth_val = report.get('depth_meters', '')
        diameter_val = report.get('diameter_mm', '')
        depth_str = str(depth_val) if depth_val else '-'
        diameter_str = str(diameter_val) if diameter_val else '-'
        
        # ترتيب الصف من اليمين لليسار مباشرة (بدون عكس)
        # معالجة رقم الرخصة
        license_num = report.get('license_number', '')
        if not license_num or license_num == '' or license_num is None:
            license_num = 'لم يتم إصدار رخصة'
        
        row = [
            created_at.strftime('%Y-%m-%d') if created_at else '',  # تاريخ الإنشاء - يمين
            report.get('contractor', ''),  # المقاول
            diameter_str,  # القطر بالملليمتر
            depth_str,  # العمق بالمتر
            report.get('report_type', ''),  # نوع البلاغ
            report.get('status', ''),  # الحالة
            license_num,  # رقم الرخصة
            report_num,  # رقم البلاغ مع CCB- (بدون عكس)
            shorten_project_name(report.get('project', '')),  # المشروع
            report.get('governorate', ''),  # المحافظة
            str(idx)  # رقم - يسار
        ]
        
        # معالجة كل خلية
        processed_row = []
        for cell in row:
            cell_str = str(cell) if cell else ''
            
            # تحقق إذا كانت الخلية تحتوي على أحرف لاتينية (مثل CCB-)
            has_latin = any(ord('A') <= ord(c) <= ord('Z') or ord('a') <= ord(c) <= ord('z') for c in cell_str)
            # تحقق إذا كانت أرقام فقط (مع - أو , أو مسافات)
            is_numeric = cell_str.replace('-', '').replace(',', '').replace(' ', '').replace('.', '').isdigit()
            
            if has_latin or is_numeric:
                # نص يحتوي على أحرف لاتينية أو أرقام - بدون معالجة bidi
                processed_row.append(cell_str)
            elif isinstance(cell, str) and cell:
                # نص عربي - نطبق معالجة bidi
                try:
                    reshaped = reshape(cell_str)
                    bidi_text = get_display(reshaped)
                    processed_row.append(bidi_text)
                except:
                    processed_row.append(cell_str)
            else:
                processed_row.append(cell_str)
        
        data.append(processed_row)
    
    # إنشاء الجدول - 11 عمود متوازن ضمن عرض الصفحة landscape A4 (802 points)
    # العروض بالـ points (معكوسة من اليمين لليسار): تاريخ، مقاول، قطر، عمق، نوع، حالة، رقم رخصة، رقم بلاغ، مشروع، محافظة، رقم
    # تعديل: توسيع الحالة (70→85)، تضييق رقم الرخصة (90→75)
    # المجموع: 65+75+50+50+65+85+75+85+105+60+28 = 743 points (ضمن 802)
    col_widths = [65, 75, 50, 50, 65, 85, 75, 85, 105, 60, 28]
    table = Table(data, colWidths=col_widths, repeatRows=1)
    # العمود 7 من اليسار (index 7) هو رقم البلاغ (CCB-)
    # والعمود 0 هو التاريخ (يحتاج خط لاتيني أيضاً)
    table.setStyle(TableStyle([
        # تنسيق الرأس
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#366092')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('FONTNAME', (0, 0), (-1, 0), 'Arabic'),
        ('FONTSIZE', (0, 0), (-1, 0), 7),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 10),
        ('TOPPADDING', (0, 0), (-1, 0), 10),
        
        # تنسيق البيانات - الخط الأساسي عربي
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('FONTNAME', (0, 1), (-1, -1), 'Arabic'),
        ('FONTSIZE', (0, 1), (-1, -1), 6.5),
        
        # خط لاتيني للأعمدة التي تحتوي على أرقام وحروف لاتينية
        # العمود 0: التاريخ (yyyy-mm-dd)
        ('FONTNAME', (0, 1), (0, -1), 'NotoSans'),
        # العمود 2: القطر (أرقام)
        ('FONTNAME', (2, 1), (2, -1), 'NotoSans'),
        # العمود 3: العمق (أرقام)
        ('FONTNAME', (3, 1), (3, -1), 'NotoSans'),
        # العمود 6: رقم الرخصة (أرقام)
        ('FONTNAME', (6, 1), (6, -1), 'NotoSans'),
        # العمود 7: رقم البلاغ (CCB-xxx)
        ('FONTNAME', (7, 1), (7, -1), 'NotoSans'),
        # العمود 10: الرقم التسلسلي
        ('FONTNAME', (10, 1), (10, -1), 'NotoSans'),
        
        ('GRID', (0, 0), (-1, -1), 1, colors.black),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.lightgrey]),
        ('RIGHTPADDING', (0, 0), (-1, -1), 4),
        ('LEFTPADDING', (0, 0), (-1, -1), 4),
        ('TOPPADDING', (0, 1), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 6),
    ]))
    
    elements.append(table)
    doc.build(elements)
    output.seek(0)
    
    return StreamingResponse(
        output,
        media_type="application/pdf",
        headers={"Content-Disposition": "attachment; filename=reports.pdf"}
    )


# ============= DATA MIGRATION =============

@api_router.post("/admin/migrate-data")
async def migrate_old_data(current_user: User = Depends(get_current_admin_user)):
    """تحديث البيانات القديمة لإضافة حقل المشروع"""
    
    # تحديث جميع البلاغات التي ليس لديها حقل project
    result = await db.reports.update_many(
        {"project": {"$exists": False}},
        {"$set": {"project": "مشروع إصلاح أعمال المحافظات الغربية - القطاع الأوسط"}}
    )
    
    # تحديث جميع المستخدمين الذين ليس لديهم حقل projects
    user_result = await db.users.update_many(
        {"projects": {"$exists": False}},
        {"$set": {"projects": []}}
    )
    
    return {
        "message": "تم تحديث البيانات بنجاح",
        "reports_updated": result.modified_count,
        "users_updated": user_result.modified_count
    }


# ============= AI ANALYSIS =============

@api_router.post("/reports/analyze")
async def analyze_reports(current_user: User = Depends(get_current_user)):
    query = {"is_deleted": False}
    
    # فلترة حسب صلاحيات المحافظات (إلا إذا كان admin بدون محافظات محددة)
    if current_user.role != "admin" or len(current_user.governorates) > 0:
        if len(current_user.governorates) > 0:
            query["governorate"] = {"$in": current_user.governorates}
    
    reports = await db.reports.find(query, {"_id": 0}).to_list(1000)
    
    if not reports:
        return {"analysis": "لا توجد بلاغات لتحليلها"}
    
    report_summary = f"عدد البلاغات: {len(reports)}\n\n"
    
    status_count = {}
    for report in reports:
        status = report['status']
        status_count[status] = status_count.get(status, 0) + 1
    
    report_summary += "حسب الحالة:\n"
    for status, count in status_count.items():
        report_summary += f"- {status}: {count}\n"
    
    type_count = {}
    for report in reports:
        rtype = report['report_type']
        type_count[rtype] = type_count.get(rtype, 0) + 1
    
    report_summary += "\nحسب النوع:\n"
    for rtype, count in type_count.items():
        report_summary += f"- {rtype}: {count}\n"
    
    gov_count = {}
    for report in reports:
        gov = report['governorate']
        gov_count[gov] = gov_count.get(gov, 0) + 1
    
    report_summary += "\nحسب المحافظة:\n"
    for gov, count in gov_count.items():
        report_summary += f"- {gov}: {count}\n"
    
    contractor_count = {}
    for report in reports:
        contractor = report['contractor']
        contractor_count[contractor] = contractor_count.get(contractor, 0) + 1
    
    report_summary += "\nحسب المقاول:\n"
    for contractor, count in contractor_count.items():
        report_summary += f"- {contractor}: {count}\n"
    
    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=str(uuid.uuid4()),
            system_message="أنت مساعد ذكي متخصص في تحليل بيانات البلاغات. قدم تحليلاً شاملاً ونصائح عملية بناءً على البيانات المقدمة."
        )
        chat.with_model("openai", "gpt-4o-mini")
        
        user_message = UserMessage(
            text=f"قم بتحليل البيانات التالية للبلاغات وقدم رؤى وتوصيات:\n\n{report_summary}\n\nأريد تحليلاً يشمل: الأنماط، المشاكل المحتملة، التوصيات لتحسين الأداء."
        )
        
        response = await chat.send_message(user_message)
        
        return {
            "analysis": response,
            "summary": report_summary
        }
    except Exception as e:
        return {
            "analysis": "حدث خطأ في التحليل الذكي",
            "summary": report_summary,
            "error": str(e)
        }


@api_router.get("/")
async def root():
    return {"message": "نظام إدارة البلاغات المستلمة على WFM - API"}


@api_router.get("/health")
async def health_check():
    return {"status": "healthy"}


# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_db():
    """إنشاء الـ indexes لتحسين الأداء"""
    
    # Helper function to create index safely
    async def create_index_safe(collection, keys, **kwargs):
        try:
            await collection.create_index(keys, **kwargs)
            logger.info(f"Index created: {kwargs.get('name', 'unnamed')}")
        except Exception as e:
            error_msg = str(e)
            # Ignore if index already exists or there's a name conflict
            if 'IndexOptionsConflict' in error_msg or 'already exists' in error_msg.lower():
                logger.info(f"Index already exists (skipped): {kwargs.get('name', 'unnamed')}")
            else:
                logger.error(f"Error creating index {kwargs.get('name', 'unnamed')}: {error_msg}")
                raise
    
    try:
        # ============= REPORTS COLLECTION INDEXES =============
        
        # Primary indexes - Single field
        # Using custom names to avoid conflicts with existing indexes
        # Note: MongoDB uses _id as primary key, so we create index on 'id' field for queries
        await create_index_safe(db.reports, "id", name="idx_id")
        await create_index_safe(db.reports, "report_number", name="idx_report_number")
        await create_index_safe(db.reports, "license_number", name="idx_license_number")
        await create_index_safe(db.reports, "governorate", name="idx_governorate")
        await create_index_safe(db.reports, "project", name="idx_project")
        await create_index_safe(db.reports, "contractor", name="idx_contractor")
        await create_index_safe(db.reports, "status", name="idx_status")
        await create_index_safe(db.reports, "report_type", name="idx_report_type")
        await create_index_safe(db.reports, "is_deleted", name="idx_is_deleted")
        await create_index_safe(db.reports, "created_at", name="idx_created_at")
        await create_index_safe(db.reports, "created_by", name="idx_created_by")
        
        # Compound indexes for common queries - ORDER MATTERS!
        # Most selective field first (is_deleted), then other filters, then sort field last
        
        # For main reports queries (filtered by is_deleted + other fields, sorted by created_at)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("project", 1),
            ("governorate", 1),
            ("created_at", -1)
        ], name="idx_reports_main_query")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("contractor", 1),
            ("status", 1),
            ("created_at", -1)
        ], name="idx_reports_contractor_status")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("report_type", 1),
            ("created_at", -1)
        ], name="idx_reports_type")
        
        # For search queries (report_number and license_number)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("report_number", 1)
        ], name="idx_reports_search_number")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("license_number", 1)
        ], name="idx_reports_search_license")
        
        # For 48-hour reports query
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("created_at", -1),
            ("governorate", 1),
            ("project", 1)
        ], name="idx_reports_48h")
        
        # For deleted reports (trash)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("deleted_at", -1)
        ], name="idx_reports_trash")
        
        # ============= USERS COLLECTION INDEXES =============
        await create_index_safe(db.users, "id", name="idx_users_id")
        await create_index_safe(db.users, "username", unique=True, name="idx_users_username_unique")
        await create_index_safe(db.users, "email", name="idx_users_email")
        await create_index_safe(db.users, "created_by", name="idx_users_created_by")
        await create_index_safe(db.users, "role", name="idx_users_role")
        
        # ============= CONTRACTORS COLLECTION INDEXES =============
        await create_index_safe(db.contractors, "id", name="idx_contractors_id")
        await create_index_safe(db.contractors, [("name", 1), ("project", 1)], unique=True, name="idx_contractors_name_project")
        await create_index_safe(db.contractors, "project", name="idx_contractors_project")
        
        # ============= EXTRACTS COLLECTION INDEXES =============
        await create_index_safe(db.extracts, "id", name="idx_extracts_id")
        await create_index_safe(db.extracts, [("project", 1), ("month", 1), ("year", 1)], name="idx_extracts_project_month_year")
        await create_index_safe(db.extracts, "status", name="idx_extracts_status")
        await create_index_safe(db.extracts, "created_at", name="idx_extracts_created_at")
        
        logger.info("Database indexes created successfully")
    except Exception as e:
        logger.error(f"Error creating indexes: {str(e)}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
# ============= CHAT WEBSOCKET & ENDPOINTS =============

# WebSocket endpoint للدردشة الفورية
@app.websocket("/api/ws/chat/{user_id}")
async def websocket_endpoint(websocket: WebSocket, user_id: str, token: str = None):
    # التحقق من التوكن
    if not token:
        await websocket.close(code=1008, reason="Missing authentication token")
        return
    
    try:
        # التحقق من صحة التوكن
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        token_user_id = payload.get("sub")
        
        # التأكد من أن المستخدم يتصل بـ WebSocket الخاص به فقط
        if token_user_id != user_id:
            await websocket.close(code=1008, reason="Unauthorized")
            return
            
    except JWTError:
        await websocket.close(code=1008, reason="Invalid token")
        return
    
    await manager.connect(websocket, user_id)
    try:
        while True:
            data = await websocket.receive_json()
            # إرسال الرسالة للمستقبل
            if data.get('type') == 'message':
                await manager.send_personal_message(data, data['receiver_id'])
            elif data.get('type') == 'delivered':
                await manager.send_personal_message(data, data['sender_id'])
            elif data.get('type') == 'read':
                await manager.send_personal_message(data, data['sender_id'])
    except WebSocketDisconnect:
        manager.disconnect(user_id)


# إرسال رسالة جديدة
@api_router.post("/chat/messages")
async def send_message(
    receiver_id: str = Form(...),
    message: Optional[str] = Form(None),
    file: Optional[UploadFile] = File(None),
    current_user: User = Depends(get_current_user)
):
    file_url = None
    file_type = None
    
    # رفع الملف إن وجد
    if file:
        file_ext = file.filename.split('.')[-1].lower()
        file_type = 'image' if file_ext in ['jpg', 'jpeg', 'png', 'gif'] else 'audio'
        file_name = f"chat_{current_user.id}_{int(time.time())}.{file_ext}"
        file_path = Path(f"/app/backend/uploads/chat/{file_name}")
        file_path.parent.mkdir(parents=True, exist_ok=True)
        
        with open(file_path, "wb") as f:
            f.write(await file.read())
        
        file_url = f"/api/uploads/chat/{file_name}"
    
    # حفظ الرسالة في قاعدة البيانات
    msg = Message(
        sender_id=current_user.id,
        receiver_id=receiver_id,
        message=message,
        file_url=file_url,
        file_type=file_type
    )
    
    doc = msg.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    await db.messages.insert_one(doc)
    
    # إرسال عبر WebSocket للمستقبل
    await manager.send_personal_message({
        'type': 'new_message',
        'message': doc
    }, receiver_id)
    
    return {"success": True, "message_id": msg.id}


# جلب المحادثات (قائمة المستخدمين الذين تواصلت معهم)
@api_router.get("/chat/conversations")
async def get_conversations(current_user: User = Depends(get_current_user)):
    # جلب جميع المستخدمين الذين أرسلت لهم أو استقبلت منهم رسائل
    messages = await db.messages.find({
        "$or": [
            {"sender_id": current_user.id},
            {"receiver_id": current_user.id}
        ]
    }, {"_id": 0}).to_list(10000)
    
    # استخراج user_ids الفريدة
    user_ids = set()
    for msg in messages:
        if msg['sender_id'] != current_user.id:
            user_ids.add(msg['sender_id'])
        if msg['receiver_id'] != current_user.id:
            user_ids.add(msg['receiver_id'])
    
    # جلب بيانات المستخدمين
    users = []
    for user_id in user_ids:
        user = await db.users.find_one({"id": user_id}, {"_id": 0, "hashed_password": 0})
        if user:
            # جلب آخر رسالة
            last_msg = await db.messages.find_one(
                {
                    "$or": [
                        {"sender_id": current_user.id, "receiver_id": user_id},
                        {"sender_id": user_id, "receiver_id": current_user.id}
                    ]
                },
                {"_id": 0},
                sort=[("created_at", -1)]
            )
            
            # عد الرسائل غير المقروءة
            unread_count = await db.messages.count_documents({
                "sender_id": user_id,
                "receiver_id": current_user.id,
                "is_read": False
            })
            
            users.append({
                **user,
                "last_message": last_msg,
                "unread_count": unread_count
            })
    
    # ترتيب حسب آخر رسالة
    users.sort(key=lambda x: x['last_message']['created_at'] if x.get('last_message') else '', reverse=True)
    
    return users


# جلب الرسائل مع مستخدم معين
@api_router.get("/chat/messages/{other_user_id}")
async def get_messages(other_user_id: str, current_user: User = Depends(get_current_user)):
    messages = await db.messages.find({
        "$or": [
            {"sender_id": current_user.id, "receiver_id": other_user_id},
            {"sender_id": other_user_id, "receiver_id": current_user.id}
        ]
    }, {"_id": 0}).sort("created_at", 1).to_list(1000)
    
    # تحديث الرسائل كـ مقروءة
    await db.messages.update_many(
        {"sender_id": other_user_id, "receiver_id": current_user.id, "is_read": False},
        {"$set": {"is_read": True, "read_at": datetime.now(timezone.utc).isoformat()}}
    )
    
    # إرسال إشعار بالقراءة
    await manager.send_personal_message({
        'type': 'messages_read',
        'reader_id': current_user.id
    }, other_user_id)
    
    return messages


# تعديل رسالة (خلال 10 دقائق)
@api_router.put("/chat/messages/{message_id}")
async def edit_message(
    message_id: str,
    new_message: str = Form(...),
    current_user: User = Depends(get_current_user)
):
    msg = await db.messages.find_one({"id": message_id, "sender_id": current_user.id}, {"_id": 0})
    
    if not msg:
        raise HTTPException(404, "الرسالة غير موجودة")
    
    # التحقق من مرور 10 دقائق
    created_at = datetime.fromisoformat(msg['created_at'])
    now = datetime.now(timezone.utc)
    if (now - created_at).total_seconds() > 600:  # 10 دقائق
        raise HTTPException(400, "انتهت مدة التعديل (10 دقائق)")
    
    # تحديث الرسالة
    await db.messages.update_one(
        {"id": message_id},
        {"$set": {
            "message": new_message,
            "is_edited": True,
            "edited_at": now.isoformat()
        }}
    )
    
    # إرسال التحديث عبر WebSocket
    await manager.send_personal_message({
        'type': 'message_edited',
        'message_id': message_id,
        'new_message': new_message
    }, msg['receiver_id'])
    
    return {"success": True}


# حذف رسالة
@api_router.delete("/chat/messages/{message_id}")
async def delete_message(message_id: str, current_user: User = Depends(get_current_user)):
    result = await db.messages.delete_one({"id": message_id, "sender_id": current_user['id']})
    
    if result.deleted_count == 0:
        raise HTTPException(404, "الرسالة غير موجودة")
    
    return {"success": True}


# جلب قائمة جميع المستخدمين لبدء محادثة جديدة (حسب المشروع)
@api_router.get("/chat/users")
async def get_all_users(current_user: User = Depends(get_current_user)):
    # جلب مشاريع المستخدم الحالي
    user_projects = current_user.projects or []
    
    # إذا كان admin بدون مشاريع محددة، يرى الجميع
    if current_user.role == 'admin' and not user_projects:
        users = await db.users.find(
            {"id": {"$ne": current_user.id}},
            {"_id": 0, "hashed_password": 0}
        ).to_list(1000)
    else:
        # فلترة المستخدمين الذين لديهم مشروع مشترك
        users = await db.users.find(
            {
                "id": {"$ne": current_user.id},
                "$or": [
                    {"projects": {"$in": user_projects}},
                    {"projects": {"$size": 0}}  # المستخدمين بدون مشاريع محددة
                ]
            },
            {"_id": 0, "hashed_password": 0}
        ).to_list(1000)
    
    # إضافة معلومات المشاريع المشتركة لكل مستخدم
    for user in users:
        user_shared_projects = []
        if user.get('projects'):
            user_shared_projects = list(set(user['projects']) & set(user_projects))
        user['shared_projects'] = user_shared_projects
    
    return users


# ============= نظام دردشة بسيط =============

# جلب الرسائل مع مستخدم (آخر 100 رسالة فقط للأداء)
@api_router.get("/chat/simple/messages/{other_user_id}")
async def get_simple_messages(other_user_id: str, current_user: User = Depends(get_current_user)):
    messages = await db.simple_messages.find({
        "$or": [
            {"sender_id": current_user.id, "receiver_id": other_user_id},
            {"sender_id": other_user_id, "receiver_id": current_user.id}
        ]
    }, {"_id": 0}).sort("created_at", -1).limit(100).to_list(100)
    
    # عكس الترتيب لعرضها من الأقدم للأحدث
    messages.reverse()
    
    # تحديث الرسائل كمقروءة
    await db.simple_messages.update_many(
        {"sender_id": other_user_id, "receiver_id": current_user.id, "is_read": False},
        {"$set": {"is_read": True}}
    )
    
    return messages


# إرسال رسالة
@api_router.post("/chat/simple/send")
async def send_simple_message(
    request: dict,
    current_user: User = Depends(get_current_user)
):
    receiver_id = request.get("receiver_id")
    message = request.get("message")
    
    if not receiver_id or not message:
        raise HTTPException(status_code=400, detail="receiver_id and message are required")
    
    msg = {
        "id": str(uuid.uuid4()),
        "sender_id": current_user.id,
        "receiver_id": receiver_id,
        "message": message,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "is_read": False
    }
    
    await db.simple_messages.insert_one(msg)
    
    return {"success": True, "message_id": msg["id"]}


# عدد الرسائل غير المقروءة
@api_router.get("/chat/unread-count")
async def get_unread_count(current_user: User = Depends(get_current_user)):
    count = await db.simple_messages.count_documents({
        "receiver_id": current_user.id,
        "is_read": False
    })
    return {"count": count}


@api_router.get("/health")
async def health_check():
    return {"status": "healthy"}

# ============= SUPPORT MESSAGES =============

@api_router.post("/support/messages", response_model=SupportMessageResponse)
async def create_support_message(message_data: SupportMessageCreate):
    """إنشاء رسالة دعم جديدة"""
    try:
        message = SupportMessage(
            name=message_data.name,
            email=message_data.email,
            message=message_data.message
        )
        await db.support_messages.insert_one(message.model_dump())
        return SupportMessageResponse(**message.model_dump())
    except Exception as e:
        logger.error(f"Error creating support message: {str(e)}")
        raise HTTPException(status_code=500, detail="حدث خطأ في إرسال الرسالة")


@api_router.get("/support/messages", response_model=List[SupportMessageResponse])
async def get_support_messages(
    status: Optional[str] = Query(None),
    current_user: User = Depends(get_current_user)
):
    """جلب رسائل الدعم - Admin ومحمود هارون فقط"""
    try:
        if current_user.role != "admin" and current_user.username not in ["Eng Mahmoud Haroun", "mahmoud_haroun"]:
            raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
        query = {"status": status} if status else {}
        messages = await db.support_messages.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
        for msg in messages:
            if isinstance(msg.get('created_at'), str):
                msg['created_at'] = datetime.fromisoformat(msg['created_at'])
        return [SupportMessageResponse(**msg) for msg in messages]
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail="حدث خطأ")


@api_router.get("/support/messages/count")
async def get_support_messages_count(current_user: User = Depends(get_current_user)):
    """عدد الرسائل الجديدة"""
    try:
        if current_user.role != "admin" and current_user.username not in ["Eng Mahmoud Haroun", "mahmoud_haroun"]:
            return {"count": 0}
        count = await db.support_messages.count_documents({"status": "جديدة"})
        return {"count": count}
    except:
        return {"count": 0}


@api_router.patch("/support/messages/{message_id}/status")
async def update_support_message_status(
    message_id: str,
    status: str = Query(...),
    current_user: User = Depends(get_current_user)
):
    """تحديث حالة الرسالة"""
    try:
        if current_user.role != "admin" and current_user.username not in ["Eng Mahmoud Haroun", "mahmoud_haroun"]:
            raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
        update_data = {"status": status}
        if status == "تم الحل":
            update_data["resolved_by"] = current_user.username
            update_data["resolved_at"] = datetime.now(timezone.utc)
        result = await db.support_messages.update_one({"id": message_id}, {"$set": update_data})
        if result.modified_count == 0:
            raise HTTPException(status_code=404, detail="غير موجودة")
        return {"message": "تم التحديث"}
    except HTTPException:
        raise
    except:
        raise HTTPException(status_code=500, detail="خطأ")

@api_router.delete("/support/messages/{message_id}")
async def delete_support_message(
    message_id: str,
    current_user: User = Depends(get_current_user)
):
    """حذف رسالة دعم"""
    try:
        if current_user.role != "admin" and current_user.username not in ["Eng Mahmoud Haroun", "mahmoud_haroun"]:
            raise HTTPException(status_code=403, detail="ليس لديك صلاحية")
        result = await db.support_messages.delete_one({"id": message_id})
        if result.deleted_count == 0:
            raise HTTPException(status_code=404, detail="الرسالة غير موجودة")
        return {"message": "تم حذف الرسالة بنجاح"}
    except HTTPException:
        raise
    except:
        raise HTTPException(status_code=500, detail="خطأ في حذف الرسالة")


# Include router
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("startup")
async def startup_db():
    """إنشاء الـ indexes لتحسين الأداء"""
    
    # Helper function to create index safely
    async def create_index_safe(collection, keys, **kwargs):
        try:
            await collection.create_index(keys, **kwargs)
            logger.info(f"Index created: {kwargs.get('name', 'unnamed')}")
        except Exception as e:
            error_msg = str(e)
            # Ignore if index already exists or there's a name conflict
            if 'IndexOptionsConflict' in error_msg or 'already exists' in error_msg.lower():
                logger.info(f"Index already exists (skipped): {kwargs.get('name', 'unnamed')}")
            else:
                logger.error(f"Error creating index {kwargs.get('name', 'unnamed')}: {error_msg}")
                raise
    
    try:
        # ============= REPORTS COLLECTION INDEXES =============
        
        # Primary indexes - Single field
        # Using custom names to avoid conflicts with existing indexes
        # Note: MongoDB uses _id as primary key, so we create index on 'id' field for queries
        await create_index_safe(db.reports, "id", name="idx_id")
        await create_index_safe(db.reports, "report_number", name="idx_report_number")
        await create_index_safe(db.reports, "license_number", name="idx_license_number")
        await create_index_safe(db.reports, "governorate", name="idx_governorate")
        await create_index_safe(db.reports, "project", name="idx_project")
        await create_index_safe(db.reports, "contractor", name="idx_contractor")
        await create_index_safe(db.reports, "status", name="idx_status")
        await create_index_safe(db.reports, "report_type", name="idx_report_type")
        await create_index_safe(db.reports, "is_deleted", name="idx_is_deleted")
        await create_index_safe(db.reports, "created_at", name="idx_created_at")
        await create_index_safe(db.reports, "created_by", name="idx_created_by")
        
        # Compound indexes for common queries - ORDER MATTERS!
        # Most selective field first (is_deleted), then other filters, then sort field last
        
        # For main reports queries (filtered by is_deleted + other fields, sorted by created_at)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("project", 1),
            ("governorate", 1),
            ("created_at", -1)
        ], name="idx_reports_main_query")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("contractor", 1),
            ("status", 1),
            ("created_at", -1)
        ], name="idx_reports_contractor_status")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("report_type", 1),
            ("created_at", -1)
        ], name="idx_reports_type")
        
        # For search queries (report_number and license_number)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("report_number", 1)
        ], name="idx_reports_search_number")
        
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("license_number", 1)
        ], name="idx_reports_search_license")
        
        # For 48-hour reports query
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("created_at", -1),
            ("governorate", 1),
            ("project", 1)
        ], name="idx_reports_48h")
        
        # For deleted reports (trash)
        await create_index_safe(db.reports, [
            ("is_deleted", 1),
            ("deleted_at", -1)
        ], name="idx_reports_trash")
        
        # ============= USERS COLLECTION INDEXES =============
        await create_index_safe(db.users, "id", name="idx_users_id")
        await create_index_safe(db.users, "username", unique=True, name="idx_users_username_unique")
        await create_index_safe(db.users, "email", name="idx_users_email")
        await create_index_safe(db.users, "created_by", name="idx_users_created_by")
        await create_index_safe(db.users, "role", name="idx_users_role")
        
        # ============= CONTRACTORS COLLECTION INDEXES =============
        await create_index_safe(db.contractors, "id", name="idx_contractors_id")
        await create_index_safe(db.contractors, [("name", 1), ("project", 1)], unique=True, name="idx_contractors_name_project")
        await create_index_safe(db.contractors, "project", name="idx_contractors_project")
        
        # ============= EXTRACTS COLLECTION INDEXES =============
        await create_index_safe(db.extracts, "id", name="idx_extracts_id")
        await create_index_safe(db.extracts, [("project", 1), ("month", 1), ("year", 1)], name="idx_extracts_project_month_year")
        await create_index_safe(db.extracts, "status", name="idx_extracts_status")
        await create_index_safe(db.extracts, "created_at", name="idx_extracts_created_at")
        
        logger.info("Database indexes created successfully")
    except Exception as e:
        logger.error(f"Error creating indexes: {str(e)}")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


# ============= CHAT WEBSOCKET & ENDPOINTS =============

# WebSocket endpoint للدردشة الفورية
