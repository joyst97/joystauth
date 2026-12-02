import os
import datetime
from sqlalchemy import create_engine, Column, String, Integer, Boolean, DateTime, Text, ForeignKey, UniqueConstraint
from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy.orm import sessionmaker, relationship

DATABASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATABASE_FILE = os.path.join(DATABASE_DIR, "joyst_corp.db")
if os.environ.get("VERCEL") or os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
    DATABASE_FILE = "/tmp/joyst_corp.db"

# Primary Supabase Production PostgreSQL Database URL (Port 5432 Session Pooler / Direct)
DEFAULT_SUPABASE_URL = "postgresql+psycopg2://postgres.bgtudwhxgckclsxsiknr:Tm%409718424084@aws-0-eu-central-1.pooler.supabase.com:5432/postgres?sslmode=require"
DATABASE_URL = os.environ.get("DATABASE_URL") or DEFAULT_SUPABASE_URL

def format_database_url(url: str) -> str:
    if not url:
        return DEFAULT_SUPABASE_URL
    url = url.strip()
    if url.startswith("postgres://"):
        url = url.replace("postgres://", "postgresql+psycopg2://", 1)
    elif url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+psycopg2://", 1)

    # Convert read-only transaction pooler (6543) to read-write session mode (5432)
    if ":6543" in url:
        url = url.replace(":6543", ":5432")
        
    import re
    import urllib.parse
    m = re.match(r'^(postgresql(?:\+\w+)?://)([^:]+):(.+)@([^@]+)$', url)
    if m:
        prefix, user, password, host_part = m.groups()
        encoded_pass = urllib.parse.quote(urllib.parse.unquote(password))
        url = f"{prefix}{user}:{encoded_pass}@{host_part}"
    return url

formatted_db_url = format_database_url(DATABASE_URL)
connect_args = {}
if "supabase" in formatted_db_url.lower() or "sslmode" not in formatted_db_url.lower():
    connect_args["sslmode"] = "require"

engine = create_engine(
    formatted_db_url,
    connect_args=connect_args,
    pool_pre_ping=True,
    pool_size=15,
    max_overflow=25,
    pool_recycle=300
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()

class Developer(Base):
    __tablename__ = "developers"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(50), unique=True, index=True, nullable=False)
    email = Column(String(120), unique=True, index=True, nullable=True)
    password_hash = Column(String(255), nullable=False)
    owner_id = Column(String(32), unique=True, index=True, nullable=False)
    api_key = Column(String(64), unique=True, index=True, nullable=True)
    plan = Column(String(20), default="Free") # Free, Developer, Enterprise
    avatar_url = Column(String(500), nullable=True)
    discord_id = Column(String(50), unique=True, index=True, nullable=True)
    max_apps = Column(Integer, default=3)
    max_users_per_app = Column(Integer, default=1000)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    applications = relationship("Application", back_populates="developer", cascade="all, delete-orphan")
    resellers = relationship("Reseller", back_populates="developer", cascade="all, delete-orphan")
    custom_clients = relationship("CustomClient", back_populates="developer", cascade="all, delete-orphan")

class Application(Base):
    __tablename__ = "applications"
    id = Column(Integer, primary_key=True, index=True)
    developer_id = Column(Integer, ForeignKey("developers.id"), nullable=False)
    name = Column(String(100), index=True, nullable=False)
    owner_id = Column(String(32), index=True, nullable=False)
    secret = Column(String(64), unique=True, index=True, nullable=False)
    version = Column(String(20), default="1.0")
    status = Column(String(20), default="enabled") # enabled, disabled, maintenance, paused
    custom_status = Column(String(50), default="UNDETECTED") # UNDETECTED, ONLINE, UPDATING, MAINTENANCE, OFFLINE
    hwid_lock_enabled = Column(Boolean, default=True)
    allow_user_hwid_reset = Column(Boolean, default=False)
    vpn_block_enabled = Column(Boolean, default=False)
    hash_check_enabled = Column(Boolean, default=False)
    app_hash = Column(String(64), default="")
    session_timeout_minutes = Column(Integer, default=60)
    download_link = Column(String(500), default="")
    custom_message = Column(String(500), default="")
    # Custom Response Messages Hub (100% Configurable from Dashboard)
    login_success_message = Column(String(500), default="Welcome back! Logged in successfully.")
    login_failed_message = Column(String(500), default="Invalid username or password.")
    user_not_found_message = Column(String(500), default="Username does not exist.")
    hwid_mismatch_message = Column(String(500), default="HWID Mismatch! Your account is locked to another computer.")
    maintenance_message = Column(String(500), default="Application is under maintenance. Please check back soon.")
    expired_sub_message = Column(String(500), default="Your subscription has expired! Please renew.")
    banned_user_message = Column(String(500), default="Account is banned!")
    brute_force_ban_message = Column(String(500), default="Too many invalid attempts! Your PC hardware and IP are permanently banned.")
    blacklist_message = Column(String(500), default="Access Denied! Your IP or Machine HWID has been blacklisted.")
    invalid_license_message = Column(String(500), default="Invalid license key.")
    used_license_message = Column(String(500), default="This license key is already used.")
    paused_license_message = Column(String(500), default="This license key is paused by administrator.")
    revoked_license_message = Column(String(500), default="This license key has been revoked.")
    register_success_message = Column(String(500), default="Account created successfully! You are now logged in.")
    license_login_success_message = Column(String(500), default="License authenticated successfully!")
    hash_mismatch_message = Column(String(500), default="Executable integrity verification failed! Modified or cracked binary detected.")
    version_mismatch_message = Column(String(500), default="Update required! Please download the latest version.")
    vpn_blocked_message = Column(String(500), default="VPN or Proxy connections are strictly prohibited.")

    webhook_url = Column(String(500), default="")
    webhook_bot_name = Column(String(100), default="JOYST AUTH SHIELD")
    webhook_avatar_url = Column(String(500), default="https://joystauth.cc/static/img/joyst_logo.png")
    webhook_on_login = Column(Boolean, default=True)
    webhook_on_register = Column(Boolean, default=True)
    webhook_on_hwid_reset = Column(Boolean, default=True)
    webhook_on_failed = Column(Boolean, default=True)
    webhook_on_key_gen = Column(Boolean, default=True)
    webhook_on_ban = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    developer = relationship("Developer", back_populates="applications")
    users = relationship("User", back_populates="app", cascade="all, delete-orphan")
    licenses = relationship("License", back_populates="app", cascade="all, delete-orphan")
    variables = relationship("AppVariable", back_populates="app", cascade="all, delete-orphan")
    files = relationship("AppFile", back_populates="app", cascade="all, delete-orphan")
    logs = relationship("AuditLog", back_populates="app", cascade="all, delete-orphan")
    tiers = relationship("SubscriptionTier", back_populates="app", cascade="all, delete-orphan")
    blacklists = relationship("Blacklist", back_populates="app", cascade="all, delete-orphan")
    notifications = relationship("AppNotification", back_populates="app", cascade="all, delete-orphan")

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    username = Column(String(100), index=True, nullable=False)
    password_hash = Column(String(255), nullable=True)
    hwid = Column(String(255), nullable=True, index=True)
    hwid_lock_override = Column(Boolean, default=None)
    last_ip = Column(String(45), default="")
    registered_ip = Column(String(45), default="")
    subscription_tier = Column(String(50), default="default")
    level = Column(Integer, default=1)
    expires_at = Column(DateTime, nullable=True)
    is_banned = Column(Boolean, default=False)
    ban_reason = Column(String(255), default="")
    key_used = Column(String(100), default="", index=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    last_login = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="users")
    sessions = relationship("Session", back_populates="user", cascade="all, delete-orphan")

class License(Base):
    __tablename__ = "licenses"
    __table_args__ = (UniqueConstraint('app_id', 'license_key', name='uix_app_license_key'),)
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    license_key = Column(String(100), index=True, nullable=False)
    duration_days = Column(Integer, default=30)
    level = Column(String(50), default="default")
    level_rank = Column(Integer, default=1)
    status = Column(String(20), default="unused", index=True)
    used_by_username = Column(String(100), default="")
    used_at = Column(DateTime, nullable=True)
    created_by_reseller = Column(String(100), default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    notes = Column(String(255), default="")

    app = relationship("Application", back_populates="licenses")

class SubscriptionTier(Base):
    __tablename__ = "subscription_tiers"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    name = Column(String(50), nullable=False)
    level_rank = Column(Integer, default=1)
    description = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="tiers")

class AppVariable(Base):
    __tablename__ = "app_variables"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    name = Column(String(100), index=True, nullable=False)
    value = Column(Text, nullable=False)
    is_encrypted = Column(Boolean, default=True)
    is_user_writable = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="variables")

class AppFile(Base):
    __tablename__ = "app_files"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    file_id = Column(String(100), unique=True, index=True, nullable=False)
    file_name = Column(String(255), nullable=False)
    file_size = Column(Integer, default=0)
    file_url = Column(String(500), default="")
    file_path = Column(String(500), nullable=True)
    file_hash = Column(String(64), default="")
    auth_required = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="files")

class Blacklist(Base):
    __tablename__ = "blacklists"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    type = Column(String(20), nullable=False)
    data = Column(String(255), nullable=False)
    reason = Column(String(255), default="Blacklisted by Admin")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="blacklists")

class AppNotification(Base):
    __tablename__ = "app_notifications"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    title = Column(String(150), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(20), default="info") # info, success, warning, danger
    is_active = Column(Boolean, default=True)
    show_on_login = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    app = relationship("Application", back_populates="notifications")

class Reseller(Base):
    __tablename__ = "resellers"
    id = Column(Integer, primary_key=True, index=True)
    developer_id = Column(Integer, ForeignKey("developers.id"), nullable=False, index=True)
    username = Column(String(100), nullable=False)
    password_hash = Column(String(255), nullable=False)
    balance = Column(Integer, default=100)
    allowed_apps = Column(String(255), default="all")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    developer = relationship("Developer", back_populates="resellers")

class CustomClient(Base):
    __tablename__ = "custom_clients"
    id = Column(Integer, primary_key=True, index=True)
    developer_id = Column(Integer, ForeignKey("developers.id"), nullable=False, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    discord_id = Column(String(50), unique=True, index=True, nullable=True)
    allowed_apps = Column(String(255), default="") # Comma-separated app IDs
    notes = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    developer = relationship("Developer", back_populates="custom_clients")

class PlanKey(Base):
    __tablename__ = "plan_keys"
    id = Column(Integer, primary_key=True, index=True)
    key_code = Column(String(100), unique=True, index=True, nullable=False)
    target_plan = Column(String(20), nullable=False) # Developer, Enterprise
    is_used = Column(Boolean, default=False)
    used_by_username = Column(String(100), default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

class Session(Base):
    __tablename__ = "sessions"
    id = Column(Integer, primary_key=True, index=True)
    session_token = Column(String(100), unique=True, index=True, nullable=False)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=False, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    hwid = Column(String(255), nullable=True)
    ip_address = Column(String(45), default="")
    encryption_key = Column(String(64), nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)
    is_valid = Column(Boolean, default=True)

    user = relationship("User", back_populates="sessions")


class ChangelogEntry(Base):
    __tablename__ = "changelog_entries"
    id = Column(Integer, primary_key=True, index=True)
    version = Column(String(50), nullable=False)
    title = Column(String(200), nullable=False)
    category = Column(String(50), default="Feature") # Security, Feature, Performance, UI, Fix
    description = Column(Text, nullable=False)
    author = Column(String(100), default="Joyst Core Team")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    app_id = Column(Integer, ForeignKey("applications.id"), nullable=True, index=True)
    username = Column(String(100), default="")
    action = Column(String(50), nullable=False)
    ip_address = Column(String(45), default="")
    hwid = Column(String(255), default="")
    details = Column(String(500), default="")
    status = Column(String(20), default="INFO")
    timestamp = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    app = relationship("Application", back_populates="logs")

class LibBypassClient(Base):
    __tablename__ = "lib_bypass_clients"
    id = Column(Integer, primary_key=True, index=True)
    username = Column(String(100), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    credits_quota = Column(Integer, default=50) # -1 for unlimited
    credits_used = Column(Integer, default=0)
    api_key = Column(String(64), unique=True, index=True, nullable=False)
    is_active = Column(Boolean, default=True)
    daily_limit = Column(Integer, default=50)
    notes = Column(String(255), default="")
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    keys = relationship("LibBypassKey", back_populates="client", cascade="all, delete-orphan")

class LibBypassKey(Base):
    __tablename__ = "lib_bypass_keys"
    id = Column(Integer, primary_key=True, index=True)
    license_key = Column(String(100), unique=True, index=True, nullable=False)
    days = Column(Integer, default=30)
    created_by_type = Column(String(20), default="master") # 'master' or 'client'
    created_by_username = Column(String(100), default="Tanmay (Master)")
    client_id = Column(Integer, ForeignKey("lib_bypass_clients.id"), nullable=True)
    note = Column(String(255), default="")
    status = Column(String(20), default="active")
    hwid = Column(String(255), nullable=True, default=None)
    hwid_resets = Column(Integer, default=0)
    expires_at = Column(String(50), nullable=True)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    client = relationship("LibBypassClient", back_populates="keys")

class GuildBotConfig(Base):
    __tablename__ = "guild_bot_configs"
    id = Column(Integer, primary_key=True, index=True)
    guild_id = Column(String(50), unique=True, index=True, nullable=False)
    owner_discord_id = Column(String(50), nullable=True)
    owner_username = Column(String(100), nullable=True)
    staff_role_ids = Column(Text, default="[]")
    log_channel_id = Column(String(50), nullable=True)
    updated_at = Column(DateTime, default=datetime.datetime.utcnow)

def init_db():
    Base.metadata.create_all(bind=engine)

    from sqlalchemy import text
    columns = [
        ("developers", "api_key", "VARCHAR(64)"),
        ("developers", "discord_id", "VARCHAR(50)"),
        ("developers", "max_apps", "INTEGER DEFAULT 3"),
        ("developers", "max_users_per_app", "INTEGER DEFAULT 1000"),
        ("applications", "custom_status", "VARCHAR(50) DEFAULT 'UNDETECTED'"),
        ("applications", "vpn_block_enabled", "BOOLEAN DEFAULT FALSE"),
        ("applications", "allow_user_hwid_reset", "BOOLEAN DEFAULT FALSE"),
        ("applications", "hash_check_enabled", "BOOLEAN DEFAULT FALSE"),
        ("applications", "app_hash", "VARCHAR(64) DEFAULT ''"),
        ("applications", "download_link", "VARCHAR(500) DEFAULT ''"),
        ("applications", "custom_message", "VARCHAR(500) DEFAULT ''"),
        ("applications", "login_success_message", "VARCHAR(500) DEFAULT 'Welcome back! Logged in successfully.'"),
        ("applications", "login_failed_message", "VARCHAR(500) DEFAULT 'Invalid username or password.'"),
        ("applications", "hwid_mismatch_message", "VARCHAR(500) DEFAULT 'HWID Mismatch! Your account is locked to another computer.'"),
        ("applications", "maintenance_message", "VARCHAR(500) DEFAULT 'Application is under maintenance. Please check back soon.'"),
        ("applications", "user_not_found_message", "VARCHAR(500) DEFAULT 'Username does not exist.'"),
        ("applications", "expired_sub_message", "VARCHAR(500) DEFAULT 'Your subscription has expired! Please renew.'"),
        ("applications", "banned_user_message", "VARCHAR(500) DEFAULT 'Account is banned!'"),
        ("applications", "brute_force_ban_message", "VARCHAR(500) DEFAULT 'Too many invalid attempts! Your PC hardware and IP are permanently banned.'"),
        ("applications", "blacklist_message", "VARCHAR(500) DEFAULT 'Access Denied! Your IP or Machine HWID has been blacklisted.'"),
        ("applications", "invalid_license_message", "VARCHAR(500) DEFAULT 'Invalid license key.'"),
        ("applications", "used_license_message", "VARCHAR(500) DEFAULT 'This license key is already used.'"),
        ("applications", "paused_license_message", "VARCHAR(500) DEFAULT 'This license key is paused by administrator.'"),
        ("applications", "revoked_license_message", "VARCHAR(500) DEFAULT 'This license key has been revoked.'"),
        ("applications", "register_success_message", "VARCHAR(500) DEFAULT 'Account created successfully! You are now logged in.'"),
        ("applications", "license_login_success_message", "VARCHAR(500) DEFAULT 'License authenticated successfully!'"),
        ("applications", "hash_mismatch_message", "VARCHAR(500) DEFAULT 'Executable integrity verification failed! Modified or cracked binary detected.'"),
        ("applications", "version_mismatch_message", "VARCHAR(500) DEFAULT 'Update required! Please download the latest version.'"),
        ("applications", "vpn_blocked_message", "VARCHAR(500) DEFAULT 'VPN or Proxy connections are strictly prohibited.'"),
        ("applications", "webhook_bot_name", "VARCHAR(100) DEFAULT 'JOYST AUTH SHIELD'"),
        ("applications", "webhook_avatar_url", "VARCHAR(500) DEFAULT 'https://joystauth.cc/static/img/joyst_logo.png'"),
        ("applications", "webhook_on_login", "BOOLEAN DEFAULT TRUE"),
        ("applications", "webhook_on_register", "BOOLEAN DEFAULT TRUE"),
        ("applications", "webhook_on_hwid_reset", "BOOLEAN DEFAULT TRUE"),
        ("applications", "webhook_on_failed", "BOOLEAN DEFAULT TRUE"),
        ("custom_clients", "discord_id", "VARCHAR(50)"),
        ("custom_clients", "allowed_apps", "VARCHAR(255) DEFAULT ''"),
        ("custom_clients", "notes", "VARCHAR(255) DEFAULT ''"),
        ("custom_clients", "created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"),
        ("applications", "webhook_on_key_gen", "BOOLEAN DEFAULT TRUE"),
        ("applications", "webhook_on_ban", "BOOLEAN DEFAULT TRUE"),
        ("users", "level", "INTEGER DEFAULT 1"),
        ("licenses", "level_rank", "INTEGER DEFAULT 1"),
        ("licenses", "created_by_reseller", "VARCHAR(100) DEFAULT ''"),
        ("app_variables", "is_user_writable", "BOOLEAN DEFAULT FALSE"),
        ("app_files", "file_url", "VARCHAR(500) DEFAULT ''"),
        ("app_files", "auth_required", "BOOLEAN DEFAULT TRUE"),
        ("subscription_tiers", "description", "VARCHAR(255) DEFAULT ''"),
        ("developers", "avatar_url", "VARCHAR(500) DEFAULT ''"),
        ("lib_bypass_keys", "hwid", "VARCHAR(255) DEFAULT NULL"),
        ("lib_bypass_keys", "hwid_resets", "INTEGER DEFAULT 0"),
        ("lib_bypass_clients", "discord_webhook", "VARCHAR(500) DEFAULT ''")
    ]

    for table, col, col_def in columns:
        try:
            with engine.connect() as conn:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN IF NOT EXISTS {col} {col_def}"))
                conn.commit()
                continue
        except Exception:
            pass
            
        try:
            with engine.connect() as conn:
                conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {col} {col_def}"))
                conn.commit()
        except Exception:
            pass

    try:
        from sqlalchemy.orm import sessionmaker
        SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
        seed_db = SessionLocal()
        if seed_db.query(ChangelogEntry).count() == 0:
            entries = [
                ChangelogEntry(
                    version="v2.5.0",
                    title="Direct Bot Dispatch & Unified OAuth Account Linking",
                    category="Security",
                    description="• Instant real-time platform event logs dispatched directly to Discord Channel 1538975494207438928 with zero webhook delay.\n• Unified single-developer workspace linking Google and Discord logins with identical email.\n• Motherboard BIOS UUID enclave encryption upgrade with anti-tamper telemetry.",
                    author="Joyst SecOps"
                ),
                ChangelogEntry(
                    version="v2.4.0",
                    title="Modern Cyber Aesthetics & Responsive Full-Width Engine",
                    category="UI",
                    description="• Obsidian glass inputs with vibrant crimson focus glows and cyber stat pods.\n• Full-width zero-overflow flexbox engine across all dashboard consoles.\n• Per-account circular avatar synchronization with Discord CDN profile images.",
                    author="Joyst UI Team"
                ),
                ChangelogEntry(
                    version="v2.2.0",
                    title="Dynamic Multi-Tier Encryption & Reseller Protocol",
                    category="Feature",
                    description="• Autonomous Sub-Account credit provisioning with automated license generation.\n• AES-256-GCM ephemeral session token rotation for C++, C#, Python, and Node.js SDKs.\n• Real-time heartbeat keep-alive with instant killswitch protection.",
                    author="Joyst Core Team"
                ),
                ChangelogEntry(
                    version="v2.0.0",
                    title="Next-Gen HWID & Cloud Authentication Enclave Release",
                    category="Performance",
                    description="• Launch of Joyst Auth cloud licensing framework.\n• Microsecond rest round-trip caching with 99.99% infrastructure uptime.",
                    author="Joyst Architect"
                )
            ]
            seed_db.add_all(entries)
            seed_db.commit()

        # Seed / Sync all official Lib Bypass keys
        initial_lib_keys = [
            {"license_key": "6969", "days": 999, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 20, 11, 55, 25), "expires_at": datetime.datetime(2029, 6, 15)},
            {"license_key": "SHUBH1", "days": 7, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 20, 9, 24, 2), "expires_at": datetime.datetime(2026, 9, 27)},
            {"license_key": "KAVISH1", "days": 5, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 20, 9, 30, 42), "expires_at": datetime.datetime(2026, 9, 25)},
            {"license_key": "KFX4-1FE8-SM0E-URLJ", "days": 60, "created_by_username": "lucius_gg", "note": "Client", "created_at": datetime.datetime(2026, 9, 20, 16, 26, 5), "expires_at": datetime.datetime(2026, 11, 19)},
            {"license_key": "ROHIT1", "days": 99, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 21, 7, 53, 10), "expires_at": datetime.datetime(2026, 12, 29)},
            {"license_key": "GHOST99", "days": 99, "created_by_username": "classy_72", "note": "Client", "created_at": datetime.datetime(2026, 9, 21, 7, 57, 57), "expires_at": datetime.datetime(2026, 12, 29)},
            {"license_key": "8RYU-QG81-9ZC9-CADU", "days": 99, "created_by_username": "classy_72", "note": "Client", "created_at": datetime.datetime(2026, 9, 21, 11, 28, 55), "expires_at": datetime.datetime(2026, 12, 29)},
            {"license_key": "VHQ4-COBO-PNCZ-E67X", "days": 1, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 22, 17, 18, 27), "expires_at": datetime.datetime(2026, 9, 23)},
            {"license_key": "HII BROO", "days": 20, "created_by_username": "classy_72", "note": "Client", "created_at": datetime.datetime(2026, 9, 22, 18, 4, 28), "expires_at": datetime.datetime(2026, 10, 12)},
            {"license_key": "QOSC-JFLH-MGIW-5L2F", "days": 99, "created_by_username": "classy_72", "note": "Client", "created_at": datetime.datetime(2026, 9, 22, 18, 4, 46), "expires_at": datetime.datetime(2026, 12, 30)},
            {"license_key": "8BAD-6U2G-0R31-PWDB", "days": 999, "created_by_username": "classy_72", "note": "Client", "created_at": datetime.datetime(2026, 9, 23, 5, 21, 32), "expires_at": datetime.datetime(2029, 6, 18)},
            {"license_key": "TAMALQ", "days": 99, "created_by_username": "joystcorp", "note": "Client", "created_at": datetime.datetime(2026, 9, 23, 13, 28, 50), "expires_at": datetime.datetime(2026, 12, 31)}
        ]

        for kdata in initial_lib_keys:
            existing = seed_db.query(LibBypassKey).filter(LibBypassKey.license_key == kdata["license_key"]).first()
            if existing:
                existing.days = kdata["days"]
                existing.created_by_type = "master"
                existing.created_by_username = kdata["created_by_username"]
                existing.note = kdata["note"]
                existing.status = "active"
                if kdata.get("expires_at"):
                    existing.expires_at = kdata["expires_at"]
            else:
                new_key = LibBypassKey(
                    license_key=kdata["license_key"],
                    days=kdata["days"],
                    created_by_type="master",
                    created_by_username=kdata["created_by_username"],
                    note=kdata["note"],
                    status="active",
                    created_at=kdata["created_at"],
                    expires_at=kdata.get("expires_at")
                )
                seed_db.add(new_key)

        seed_db.commit()
        seed_db.close()
    except Exception as e:
        print(f"Database seed notice: {e}")

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
