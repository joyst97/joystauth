import discord
from discord.ext import commands, tasks
from discord import app_commands
import requests
import json
import os
from typing import Optional, List, Dict, Any, Union

CONFIG_PATH = os.path.join(os.path.dirname(__file__), "config.json")

def load_config():
    cfg = {
        "token": os.environ.get("DISCORD_BOT_TOKEN", ""),
        "api_url": os.environ.get("API_URL", "https://joystauth.cc"),
        "admin_token": "YOUR_JWT_ADMIN_TOKEN_HERE",
        "default_app_id": 1,
        "guild_id": None
    }
    if os.path.exists(CONFIG_PATH):
        try:
            with open(CONFIG_PATH, "r") as f:
                disk_cfg = json.load(f)
                cfg.update(disk_cfg)
        except Exception:
            pass
    if os.environ.get("DISCORD_BOT_TOKEN"):
        cfg["token"] = os.environ.get("DISCORD_BOT_TOKEN")
    return cfg

config = load_config()

intents = discord.Intents.default()
intents.message_content = True
intents.members = True
bot = commands.Bot(command_prefix="!", intents=intents)

# ==================== SERVER CUSTOM ANIMATED EMOJIS ====================
EMOJI = {
    "dot": "<a:black_dot:1535579629253951489>",
    "tick": "<a:CB_greentick:1441097547350282260>",
    "cross": "<a:redtick:1441097679407943782>",
    "bolt": "<a:13969niebieskipiorun:1441085314272722959>",
    "shield": "<a:13969niebieskipiorun:1441085314272722959>",
    "alert": "<a:22593alert:1441088162976895120>",
    "loading": "<a:Green_Loading:1534236460163661976>",
    "bot": "<a:dev:1528079861283946538>",
    "gear": "<a:9093settings:1441087243996496079>",
    "crown": "<a:86751whitedripheart:1320786130869817526>",
    "arrow": "<a:32877animatedarrowbluelite:1396718513787371530>",
    "wave": "<a:pikachu_wave:1320787117881823252>",
    "giveaway": "<a:Giveaway86:1441323391209570446>"
}

# Theme Palette (High-Contrast Cyberpunk Gradient Aesthetics)
COLOR_BRAND = 0xFF2A5F    # Neon Rose / Red Cyberpunk
COLOR_SUCCESS = 0x10B981  # Matrix Emerald
COLOR_WARNING = 0xF59E0B  # Amber Gold
COLOR_DANGER = 0xEF4444   # Crimson Ban
COLOR_PURPLE = 0x8B5CF6   # Electric Violet
COLOR_INFO = 0x38BDF8     # Cyber Sky Blue

STATUS_LIST = [
    ("watching", "🛡️ Joyst Auth Zero-Leak Security"),
    ("watching", "⚡ joystauth.cc • /help"),
    ("competing", "💎 Auth Infrastructure"),
    ("listening", "👑 /genkey • /adduser • /stats")
]
status_index = 0

@tasks.loop(seconds=20)
async def dynamic_presence_loop():
    global status_index
    try:
        activity_type, text = STATUS_LIST[status_index % len(STATUS_LIST)]
        status_index += 1

        if activity_type == "watching":
            act = discord.Activity(type=discord.ActivityType.watching, name=text)
        elif activity_type == "listening":
            act = discord.Activity(type=discord.ActivityType.listening, name=text)
        else:
            act = discord.Activity(type=discord.ActivityType.competing, name=text)

        await bot.change_presence(status=discord.Status.dnd, activity=act)
    except Exception:
        pass

@tasks.loop(minutes=10)
async def auto_sync_commands_loop():
    try:
        await bot.tree.sync()
        print("[JOYST BOT] 🔄 Global slash commands synced seamlessly.")
    except Exception as e:
        print(f"[JOYST SYNC NOTICE] {e}")

@bot.event
async def on_ready():
    print(f"[JOYST BOT] Online as {bot.user.name} (ID: {bot.user.id})")
    act = discord.Activity(type=discord.ActivityType.watching, name="🛡️ Joyst Auth Zero-Leak Security")
    await bot.change_presence(status=discord.Status.dnd, activity=act)
    
    # 1. PURGE ALL GUILD DUPLICATES ON ALL CONNECTED SERVERS
    for guild in bot.guilds:
        try:
            bot.tree.clear_commands(guild=guild)
            await bot.tree.sync(guild=guild)
            print(f"[JOYST BOT] 🧹 Cleared duplicate guild commands from: {guild.name}")
        except Exception as e:
            pass

    # 2. SYNC SINGLE CLEAN GLOBAL TREE
    try:
        synced = await bot.tree.sync()
        print(f"[JOYST BOT] ⚡ Successfully synced {len(synced)} unique Global slash commands (Zero Duplicates).")
    except Exception as e:
        print(f"[JOYST BOT] Global sync notice: {e}")

    if not dynamic_presence_loop.is_running():
        dynamic_presence_loop.start()
    if not auto_sync_commands_loop.is_running():
        auto_sync_commands_loop.start()

def parse_api_response(res):
    try:
        return res.json()
    except Exception:
        return {"success": False, "detail": res.text.strip() or f"HTTP Error {res.status_code}"}


STAFF_ROLES_PATH = os.path.join(os.path.dirname(__file__), "staff_roles.json")

def load_staff_roles() -> dict:
    if os.path.exists(STAFF_ROLES_PATH):
        try:
            with open(STAFF_ROLES_PATH, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}

def save_staff_roles(roles_dict: dict):
    try:
        with open(STAFF_ROLES_PATH, "w", encoding="utf-8") as f:
            json.dump(roles_dict, f, indent=2)
    except Exception:
        pass

def get_custom_staff_role_id(guild_id: int) -> int:
    roles_dict = load_staff_roles()
    return roles_dict.get(str(guild_id))

def set_custom_staff_role_id(guild_id: int, role_id: int):
    roles_dict = load_staff_roles()
    roles_dict[str(guild_id)] = role_id
    save_staff_roles(roles_dict)

def is_user_staff(interaction: discord.Interaction) -> bool:
    """Verifies if the user is a server owner, administrator, or has a staff role."""
    # 1. Master Admins
    if str(interaction.user.id) in ["956388318961086465", "1307214230134591559"]:
        return True

    # 2. Guild Owner
    if interaction.guild and interaction.user.id == interaction.guild.owner_id:
        return True

    # 3. Direct Guild Permissions & Roles
    if interaction.guild and isinstance(interaction.user, discord.Member):
        if interaction.user.guild_permissions.administrator or interaction.user.guild_permissions.manage_guild or interaction.user.guild_permissions.manage_roles:
            return True

        # Check configured custom staff role ID
        custom_role_id = get_custom_staff_role_id(interaction.guild.id)
        if custom_role_id and any(r.id == custom_role_id for r in interaction.user.roles):
            return True

        # Check role names
        staff_keywords = ["staff", "admin", "administrator", "mod", "moderator", "manager", "support", "owner", "co-owner", "founder", "developer", "dev", "operator", "seller", "reseller", "joyst staff", "joyst admin"]
        for role in interaction.user.roles:
            r_name = role.name.lower()
            if any(k in r_name for k in staff_keywords):
                return True

    return False

def get_bot_payload(interaction: discord.Interaction, **extra) -> dict:
    """Constructs universal bot request payload with Staff Role and Guild context."""
    is_staff = is_user_staff(interaction)
    guild_id = str(interaction.guild.id) if interaction.guild else None
    guild_owner_id = str(interaction.guild.owner_id) if interaction.guild else None

    payload = {
        "discord_id": str(interaction.user.id),
        "discord_username": str(interaction.user.name),
        "guild_id": guild_id,
        "guild_owner_id": guild_owner_id,
        "is_staff": is_staff,
        **extra
    }
    return payload

def fetch_developer_apps_ex(interaction: discord.Interaction):
    try:
        payload = get_bot_payload(interaction)
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/apps", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            return data.get("apps", []), None
        return [], data.get("detail") or f"API Error ({res.status_code})"
    except Exception as e:
        return [], str(e)

def fetch_developer_apps(interaction: discord.Interaction):
    apps, _ = fetch_developer_apps_ex(interaction)
    return apps


# ==================== PAGINATED APP LIST & SELECT VIEWS ====================
def _build_app_select_options(apps: list, page: int, page_size: int = 25, emoji: str = "📦") -> list:
    start = page * page_size
    page_apps = apps[start:start + page_size]
    options = []
    for app in page_apps:
        app_id = str(app.get("id", ""))
        raw_name = (app.get("name") or f"App #{app_id}").strip()
        label = raw_name[:100] if raw_name else f"App #{app_id}"
        ver = app.get("version", "1.0")
        st = app.get("custom_status") or app.get("status") or "online"
        desc = f"App ID: #{app_id} • v{ver} • {st}"[:100]
        options.append(discord.SelectOption(
            label=label,
            description=desc,
            emoji=emoji,
            value=app_id
        ))
    return options


class AppsListView(discord.ui.View):
    def __init__(self, apps: list, developer_name: str, per_page: int = 10):
        super().__init__(timeout=120)
        self.apps = apps
        self.developer_name = developer_name
        self.per_page = per_page
        self.page = 0
        self.total_pages = max(1, (len(apps) + per_page - 1) // per_page)
        self._sync_buttons()

    def _sync_buttons(self):
        self.clear_items()
        if self.total_pages > 1:
            prev_btn = discord.ui.Button(label="◀️ Prev", style=discord.ButtonStyle.secondary, disabled=(self.page <= 0))
            page_btn = discord.ui.Button(label=f"Page {self.page + 1}/{self.total_pages} ({len(self.apps)} Apps)", style=discord.ButtonStyle.primary, disabled=True)
            next_btn = discord.ui.Button(label="Next ▶️", style=discord.ButtonStyle.secondary, disabled=(self.page >= self.total_pages - 1))

            async def prev_cb(interaction: discord.Interaction):
                self.page = max(0, self.page - 1)
                self._sync_buttons()
                await interaction.response.edit_message(embed=self.build_embed(interaction), view=self)

            async def next_cb(interaction: discord.Interaction):
                self.page = min(self.total_pages - 1, self.page + 1)
                self._sync_buttons()
                await interaction.response.edit_message(embed=self.build_embed(interaction), view=self)

            prev_btn.callback = prev_cb
            next_btn.callback = next_cb
            self.add_item(prev_btn)
            self.add_item(page_btn)
            self.add_item(next_btn)

    def build_embed(self, interaction: discord.Interaction) -> discord.Embed:
        start = self.page * self.per_page
        chunk = self.apps[start:start + self.per_page]
        lines = []
        for idx, a in enumerate(chunk, start=start + 1):
            st = a.get("status", "enabled")
            c_st = a.get("custom_status") or ("MAINTENANCE" if st in ("maintenance", "paused") else "ONLINE")
            st_icon = EMOJI["alert"] if st in ("maintenance", "paused", "disabled") else EMOJI["tick"]
            lines.append(f"`{idx}.` {st_icon} **`{a['name']}`** — ID `#{a['id']}` • `v{a.get('version', '1.0')}` • `{c_st}`")

        showing_text = f"Showing {start + 1}-{start + len(chunk)} of {len(self.apps)}" if chunk else "Showing 0 of 0"
        embed = discord.Embed(
            title=f"{EMOJI['bot']}  AUTH APPLICATIONS ({len(self.apps)} Total)",
            description=(
                f"**Workspace:** `@{self.developer_name}`\n"
                f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n"
                + ("\n".join(lines) if lines else "> No applications found.") +
                f"\n\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n"
                f"{EMOJI['dot']} *Page {self.page + 1} of {self.total_pages} • {showing_text}*"
            ),
            color=COLOR_INFO
        )
        embed.set_footer(text="Joyst Auth • All Applications Directory", icon_url=interaction.user.display_avatar.url)
        return embed


class AppSelectView(discord.ui.View):
    PAGE_SIZE = 25

    def __init__(self, action_type: str, action_data: dict, apps: list):
        super().__init__(timeout=90)
        self.action_type = action_type
        self.action_data = action_data
        self.apps = apps
        self.apps_by_id = {str(a["id"]): a for a in apps}
        self.page = 0
        self.total_pages = max(1, (len(apps) + self.PAGE_SIZE - 1) // self.PAGE_SIZE)
        self._render_items()

    def _render_items(self):
        self.clear_items()
        options = _build_app_select_options(self.apps, self.page, self.PAGE_SIZE)
        placeholder = (
            f"📱 Choose Application (Page {self.page + 1}/{self.total_pages} • {len(self.apps)} Total)..."
            if self.total_pages > 1
            else f"📱 Choose target Application ({len(self.apps)} Apps)..."
        )
        select = discord.ui.Select(
            placeholder=placeholder[:150],
            min_values=1,
            max_values=1,
            options=options,
            row=0
        )
        select.callback = self.select_callback
        self.add_item(select)

        if self.total_pages > 1:
            prev_btn = discord.ui.Button(label="◀️ Prev Apps", style=discord.ButtonStyle.secondary, disabled=(self.page <= 0), row=1)
            page_btn = discord.ui.Button(label=f"Page {self.page + 1}/{self.total_pages}", style=discord.ButtonStyle.primary, disabled=True, row=1)
            next_btn = discord.ui.Button(label="Next Apps ▶️", style=discord.ButtonStyle.secondary, disabled=(self.page >= self.total_pages - 1), row=1)

            async def prev_cb(interaction: discord.Interaction):
                self.page = max(0, self.page - 1)
                self._render_items()
                await interaction.response.edit_message(view=self)

            async def next_cb(interaction: discord.Interaction):
                self.page = min(self.total_pages - 1, self.page + 1)
                self._render_items()
                await interaction.response.edit_message(view=self)

            prev_btn.callback = prev_cb
            next_btn.callback = next_cb
            self.add_item(prev_btn)
            self.add_item(page_btn)
            self.add_item(next_btn)

    async def select_callback(self, interaction: discord.Interaction):
        selected_id = interaction.data["values"][0]
        app_obj = self.apps_by_id.get(selected_id, {})
        selected_app = app_obj.get("name", selected_id)
        await interaction.response.defer(ephemeral=False)

        if self.action_type == "genkey":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/genkey", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                keys = data.get("keys", [])
                formatted_keys = "\n".join([f"{EMOJI['dot']} **`{k}`**" for k in keys])
                dur_text = f"**{self.action_data['duration_days']} Days**" if self.action_data['duration_days'] > 0 else f"**Lifetime** {EMOJI['crown']}"
                
                embed = discord.Embed(
                    title=f"{EMOJI['bolt']}  LICENSE KEYS GENERATED",
                    description=(
                        f"### {EMOJI['tick']} Successfully Generated `{len(keys)}` Key(s)\n"
                        f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Duration:** {dur_text}\n"
                        f"{EMOJI['arrow']} **Rank Tier:** `{self.action_data['level']}`\n\n"
                        f"**━━━━━━━━━ KEYS VAULT ━━━━━━━━━**\n"
                        f"{formatted_keys}\n"
                        f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**"
                    ),
                    color=COLOR_BRAND
                )
                embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(
                    title=f"{EMOJI['cross']}  KEY GENERATION FAILED",
                    description=f"> {EMOJI['alert']} **Reason:** `{data.get('detail', 'Failed to generate keys.')}`",
                    color=COLOR_DANGER
                )
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "adduser":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/adduser", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                is_same = data.get("is_same_key") or (self.action_data.get('username', '').strip() == self.action_data.get('password', '').strip())
                if is_same:
                    dur_val = self.action_data.get('duration_days', 30)
                    dur_text = f"**{dur_val} Days**" if dur_val > 0 and dur_val < 90000 else f"**Lifetime** {EMOJI['crown']}"
                    embed = discord.Embed(
                        title=f"{EMOJI['bolt']}  UNIVERSAL LICENSE KEY CREATED",
                        description=(
                            f"### {EMOJI['tick']} Key `{data['username']}` is Ready for `{selected_app}`!\n\n"
                            f"{EMOJI['arrow']} **Key:** `{data['username']}`\n"
                            f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                            f"{EMOJI['arrow']} **Duration:** {dur_text}\n"
                            f"{EMOJI['arrow']} **Rank Tier:** `{data.get('subscription', 'default')}`\n"
                            f"{EMOJI['arrow']} **Expiry Date:** `{data.get('expires_at', 'Lifetime')}`\n"
                            f"{EMOJI['arrow']} **Dual Auth:** `Works with Key Login & User/Pass Login` {EMOJI['shield']}\n\n"
                            f"**━━━━━━━━━ KEY VAULT ━━━━━━━━━**\n"
                            f"{EMOJI['dot']} **`{data['username']}`**\n"
                            f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**"
                        ),
                        color=COLOR_BRAND
                    )
                else:
                    embed = discord.Embed(
                        title=f"{EMOJI['bot']}  CLIENT ACCOUNT CREATED",
                        description=(
                            f"### {EMOJI['tick']} User `{data['username']}` is Now Active!\n"
                            f"{EMOJI['arrow']} **Username:** `{data['username']}`\n"
                            f"{EMOJI['arrow']} **Password:** `{self.action_data['password']}`\n"
                            f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                            f"{EMOJI['arrow']} **Subscription:** `{data['subscription']}`\n"
                            f"{EMOJI['arrow']} **Expiry Date:** `{data['expires_at']}`\n"
                            f"{EMOJI['arrow']} **HWID Binding:** `Ready on 1st Login` {EMOJI['shield']}"
                        ),
                        color=COLOR_SUCCESS
                    )
                embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(
                    title=f"{EMOJI['cross']}  USER CREATION FAILED",
                    description=f"> {EMOJI['alert']} **Reason:** `{data.get('detail', 'Failed to create user.')}`",
                    color=COLOR_DANGER
                )
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "maintenance":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/maintenance", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                is_maint = data.get("is_maintenance", False)
                embed = discord.Embed(
                    title=f"{'🚨' if is_maint else '🟢'}  APPLICATION MAINTENANCE MODE UPDATED",
                    description=(
                        f"### Status: **{data.get('status_label', 'UPDATED')}**\n"
                        f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Client Action:** `{'FORCE-BLOCKING ALL EXEs' if is_maint else 'ALLOWING ALL LOGINS'}`\n"
                        f"{EMOJI['arrow']} **Notice:** `{data.get('maintenance_message', 'No custom message')}`\n"
                    ),
                    color=COLOR_DANGER if is_maint else COLOR_SUCCESS
                )
                embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(
                    title=f"{EMOJI['cross']}  MAINTENANCE TOGGLE FAILED",
                    description=f"> {EMOJI['alert']} **Reason:** `{data.get('detail', 'Failed to update maintenance mode.')}`",
                    color=COLOR_DANGER
                )
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "warning":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/warning", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                embed = discord.Embed(
                    title=f"🚨  LIVE EMERGENCY WARNING BROADCASTED",
                    description=(
                        f"### {EMOJI['tick']} Warning Sent to All Running and New Clients!\n"
                        f"{EMOJI['arrow']} **Target App:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Title:** `{self.action_data.get('title')}`\n"
                        f"{EMOJI['arrow']} **Notice Body:** `{self.action_data.get('message')}`\n"
                        f"{EMOJI['arrow']} **Delivery:** `Instant In-App Pop-up on next poll / login`"
                    ),
                    color=COLOR_WARNING if self.action_data.get('type') == 'warning' else COLOR_DANGER
                )
                embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(
                    title=f"{EMOJI['cross']}  BROADCAST FAILED",
                    description=f"> {EMOJI['alert']} **Reason:** `{data.get('detail', 'Failed to broadcast warning.')}`",
                    color=COLOR_DANGER
                )
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "resethwid":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/resethwid", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                embed = discord.Embed(
                    title=f"{EMOJI['gear']}  HWID RESET COMPLETED",
                    description=(
                        f"### {EMOJI['tick']} HWID lock for `{data['username']}` has been cleared!\n\n"
                        f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                        f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Binding Status:** `Ready for New Machine` {EMOJI['shield']}"
                    ),
                    color=COLOR_SUCCESS
                )
                embed.set_footer(text="Joyst Auth Security • joystauth.cc", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(title=f"{EMOJI['cross']}  NOTICE", description=f"> {EMOJI['alert']} `{data.get('detail', 'User not found.')}`", color=COLOR_WARNING)
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "userinfo":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/userinfo", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                u = data["user"]
                status_text = f"**BANNED** {EMOJI['cross']}" if u["is_banned"] else f"**ACTIVE** {EMOJI['tick']}"
                embed = discord.Embed(
                    title=f"{EMOJI['bot']}  CLIENTFILE: {u['username']}",
                    description=(
                        f"{EMOJI['arrow']} **Application:** `{u['app_name']}`\n"
                        f"{EMOJI['arrow']} **Status:** {status_text}\n"
                        f"{EMOJI['arrow']} **Subscription:** `{u['subscription']}` (Lv.{u['level']})\n"
                        f"{EMOJI['arrow']} **Expires:** `{u['expires_at']}`\n"
                        f"{EMOJI['arrow']} **Last Login IP:** `{u['last_ip']}`\n"
                        f"{EMOJI['arrow']} **Bound HWID:** `{u['hwid'][:24]}...`" if len(u['hwid']) > 24 else f"{EMOJI['arrow']} **Bound HWID:** `{u['hwid']}`"
                    ),
                    color=COLOR_DANGER if u["is_banned"] else COLOR_SUCCESS
                )
                if u["is_banned"]:
                    embed.add_field(name=f"{EMOJI['alert']} Ban Reason", value=f"`{u['ban_reason']}`", inline=False)
                embed.set_footer(text="Joyst Auth Database • joystauth.cc", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(title=f"{EMOJI['cross']}  NOTICE", description=f"> {EMOJI['alert']} `{data.get('detail', 'User not found.')}`", color=COLOR_WARNING)
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "ban":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/ban", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                embed = discord.Embed(
                    title=f"{EMOJI['cross']}  USER ACCOUNT BANNED",
                    description=(
                        f"### {EMOJI['alert']} User `{data['username']}` Has Been Permanently Banned\n\n"
                        f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                        f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Reason:** `{data['reason']}`"
                    ),
                    color=COLOR_DANGER
                )
                embed.set_footer(text="Joyst Auth Shield • joystauth.cc", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(title=f"{EMOJI['cross']}  NOTICE", description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to ban user.')}`", color=COLOR_WARNING)
                await interaction.edit_original_response(content=None, embed=embed, view=None)

        elif self.action_type == "unban":
            self.action_data["app_name"] = selected_app
            res = requests.post(f"{config['api_url']}/api/v1/admin/bot/unban", json=self.action_data, timeout=15)
            data = parse_api_response(res)
            if res.status_code == 200 and data.get("success"):
                embed = discord.Embed(
                    title=f"{EMOJI['tick']}  USER UNBANNED",
                    description=(
                        f"### {EMOJI['wave']} User `{data['username']}` Access Restored\n\n"
                        f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                        f"{EMOJI['arrow']} **Application:** `{selected_app}`\n"
                        f"{EMOJI['arrow']} **Status:** `Authorized to Login` {EMOJI['shield']}"
                    ),
                    color=COLOR_SUCCESS
                )
                embed.set_footer(text="Joyst Auth Shield • joystauth.cc", icon_url=interaction.user.display_avatar.url)
                await interaction.edit_original_response(content=None, embed=embed, view=None)
            else:
                embed = discord.Embed(title=f"{EMOJI['cross']}  NOTICE", description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to unban user.')}`", color=COLOR_WARNING)
                await interaction.edit_original_response(content=None, embed=embed, view=None)

# ==================== SLASH COMMANDS ====================


# 0. /ping
@bot.tree.command(name="ping", description="🏓 Check live Discord bot latency & cloud telemetry")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
async def ping_cmd(interaction: discord.Interaction):
    import time
    start_time = time.perf_counter()
    await interaction.response.defer(ephemeral=False)
    end_time = time.perf_counter()

    rest_latency = round((end_time - start_time) * 1000, 2)
    ws_latency = round(bot.latency * 1000, 2) if bot.latency and bot.latency > 0 else 1.0

    embed = discord.Embed(
        title=f"{EMOJI['bolt']}  JOYST AUTH • NODE TELEMETRY",
        description=(
            f"### {EMOJI['tick']} System Status: **OPERATIONAL (0-DELAY)**\n"
            f"{EMOJI['arrow']} **Gateway Ping:** `{ws_latency} ms` {EMOJI['dot']}\n"
            f"{EMOJI['arrow']} **REST Round-Trip:** `{rest_latency} ms` {EMOJI['dot']}\n"
            f"{EMOJI['arrow']} **Security Shield:** `Active • Zero-Leak` {EMOJI['shield']}\n"
            f"{EMOJI['arrow']} **Edge Portal:** [joystauth.cc](https://joystauth.cc)"
        ),
        color=COLOR_SUCCESS if ws_latency < 120 else COLOR_WARNING,
        timestamp=discord.utils.utcnow()
    )
    embed.set_thumbnail(url="https://joystauth.cc/static/img/joyst_logo.png")
    embed.set_footer(text="Joyst Corporation • High-Speed Node Enclave", icon_url=interaction.user.display_avatar.url)
    await interaction.followup.send(embed=embed)

# 1. /help
@bot.tree.command(name="help", description="📖 View all available Joyst Auth slash commands")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
async def help_cmd(interaction: discord.Interaction):
    embed = discord.Embed(
        title=f"{EMOJI['bolt']}  JOYST AUTH • COMMAND SUITE",
        description=(
            f"**Zero-Leak Security & Licensing Engine** {EMOJI['shield']}\n"
            f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n"
            f"### {EMOJI['crown']} **Developer & Admin Commands**\n"
            f"{EMOJI['arrow']} **`/link [email_or_user]`**\n"
            f"┗ `Link Discord ID to Joyst Account in 1-Click`\n\n"
            f"{EMOJI['arrow']} **`/genkey [days] [count] [rank]`**\n"
            f"┗ `Generate License Keys with App Dropdown`\n\n"
            f"{EMOJI['arrow']} **`/adduser [user] [pass] [days]`**\n"
            f"┗ `Create Client Account with App Dropdown`\n\n"
            f"{EMOJI['arrow']} **`/genplankey [count] [plan]`**\n"
            f"┗ `Generate Paid Plan VIP Upgrade Keys`\n\n"
            f"{EMOJI['arrow']} **`/upgrade [plan_key]`**\n"
            f"┗ `Instant Upgrade Free Account to Paid Plan`\n\n"
            f"### {EMOJI['gear']} **Client & Security Management**\n"
            f"{EMOJI['arrow']} **`/resethwid [username]`**\n"
            f"┗ `Reset HWID lock for a client to bind new PC`\n\n"
            f"{EMOJI['arrow']} **`/userinfo [username]`**\n"
            f"┗ `Inspect client expiry, rank, and bound HWID`\n\n"
            f"{EMOJI['arrow']} **`/ban [user]` • `/unban [user]`**\n"
            f"┗ `Manage client security bans and permissions`\n\n"
            f"### {EMOJI['giveaway']} **Reseller & Telemetry Suite**\n"
            f"{EMOJI['arrow']} **`/addreseller [user] [pass] [balance]`**\n"
            f"┗ `Create Reseller account with Key Balance`\n\n"
            f"{EMOJI['arrow']} **`/addbalance [user] [credits]`**\n"
            f"┗ `Top up credits for an existing Reseller`\n\n"
            f"{EMOJI['arrow']} **`/stats`**\n"
            f"┗ `Live Developer Telemetry & Analytics`\n\n"
            f"{EMOJI['arrow']} **`/apps`**\n"
            f"┗ `View All Auth Applications in Your Workspace`\n\n"
            f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
        ),
        color=COLOR_BRAND
    )
    embed.set_footer(text="Joyst Auth • joystauth.cc", icon_url=interaction.user.display_avatar.url)
    await interaction.response.send_message(embed=embed, ephemeral=False)

# 2. /link
@bot.tree.command(name="link", description="🔗 Link your Discord to your Joyst Auth Developer Account")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(email_or_username="Your email address or username registered on joystauth.cc")
async def link_cmd(interaction: discord.Interaction, email_or_username: str):
    await interaction.response.defer(ephemeral=False)
    payload = {
        "discord_id": str(interaction.user.id),
        "discord_username": str(interaction.user.name),
        "email_or_username": email_or_username.strip()
    }
    if interaction.guild_id:
        payload["guild_id"] = str(interaction.guild_id)
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/link", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['tick']}  ACCOUNT LINKED SUCCESSFULLY",
                description=(
                    f"### {EMOJI['wave']} Welcome **@{interaction.user.name}**!\n\n"
                    f"{EMOJI['arrow']} **Developer:** `@{data['developer']}`\n"
                    f"{EMOJI['arrow']} **Email / ID:** `{data.get('email', 'Google Account')}`\n"
                    f"{EMOJI['arrow']} **Plan Status:** `{data['plan']} Tier` {EMOJI['crown']}\n"
                    f"{EMOJI['arrow']} **Bot Controller:** `Authorized` {EMOJI['shield']}\n\n"
                    f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**\n"
                    f"{EMOJI['dot']} You can now run `/genkey`, `/adduser`, `/stats` directly!"
                ),
                color=COLOR_SUCCESS
            )
            embed.set_footer(text="Joyst Auth • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  LINKING FAILED",
                description=(
                    f"> {EMOJI['alert']} **Error:** `{data.get('detail', 'Account not found.')}`\n\n"
                    f"**Troubleshooting:**\n"
                    f"{EMOJI['dot']} Make sure you entered your correct email or username.\n"
                    f"{EMOJI['dot']} Register on `https://joystauth.cc/register` if you haven't yet."
                ),
                color=COLOR_WARNING
            )
            embed.set_footer(text="Joyst Auth • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 3. /genkey
@bot.tree.command(name="genkey", description="⚡ Generate license keys or create a custom key for your application")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(
    days="Duration in days (-1 for lifetime)",
    count="Number of keys to generate (1-50)",
    custom_key="Optional custom key name (e.g. VIP-TEST or 123)",
    level="Subscription Rank (e.g. default, VIP)",
    app="Application Name (leave empty for Dropdown selector)"
)
async def genkey(interaction: discord.Interaction, days: int = 30, count: int = 1, custom_key: Optional[str] = None, level: str = "default", app: str = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        app_name=app,
        count=min(max(1, count), 50),
        duration_days=days,
        level=level,
        mask="JOYST-XXXX-XXXX-XXXX",
        custom_key=custom_key.strip() if custom_key else None
    )

    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("genkey", payload, apps)
            await interaction.followup.send(f"{EMOJI['bolt']} **Select target Application from dropdown below:**", view=view)
            return

    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/genkey", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            keys = data.get("keys", [])
            app_name = data.get("app_name", "JOYST")
            formatted_keys = "\n".join([f"{EMOJI['dot']} **`{k}`**" for k in keys])
            dur_text = f"**{days} Days**" if days > 0 else f"**Lifetime** {EMOJI['crown']}"

            embed = discord.Embed(
                title=f"{EMOJI['bolt']}  LICENSE KEYS GENERATED",
                description=(
                    f"### {EMOJI['tick']} Generated `{len(keys)}` Key(s) for `{app_name}`\n"
                    f"{EMOJI['arrow']} **Application:** `{app_name}`\n"
                    f"{EMOJI['arrow']} **Duration:** {dur_text}\n"
                    f"{EMOJI['arrow']} **Rank Tier:** `{level}`\n"
                    f"{EMOJI['arrow']} **Developer:** `@{data.get('developer', interaction.user.name)}`\n\n"
                    f"**━━━━━━━━━ KEYS VAULT ━━━━━━━━━**\n"
                    f"{formatted_keys}\n"
                    f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**"
                ),
                color=COLOR_BRAND
            )
            embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  KEY GENERATION NOTICE",
                description=f"> {EMOJI['alert']} **Detail:** `{data.get('detail', 'Key generation failed.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 4. /adduser
@bot.tree.command(name="adduser", description="👤 Create client username and password directly")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(
    username="Client username",
    password="Client password",
    days="Subscription duration in days (-1 for lifetime)",
    rank="Subscription Rank (e.g. default, VIP)",
    app="Application Name (leave empty for Dropdown selector)"
)
async def adduser(interaction: discord.Interaction, username: str, password: str, days: int = 30, rank: str = "default", app: str = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        app_name=app,
        username=username.strip(),
        password=password.strip(),
        duration_days=days,
        subscription_tier=rank
    )

    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("adduser", payload, apps)
            await interaction.followup.send(f"{EMOJI['bot']} **Select target Application from dropdown below:**", view=view)
            return

    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/adduser", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            is_same = data.get("is_same_key") or (username.strip() == password.strip())
            if is_same:
                dur_text = f"**{days} Days**" if days > 0 and days < 90000 else f"**Lifetime** {EMOJI['crown']}"
                embed = discord.Embed(
                    title=f"{EMOJI['bolt']}  UNIVERSAL LICENSE KEY CREATED",
                    description=(
                        f"### {EMOJI['tick']} Key `{data['username']}` is Ready for `{data['app_name']}`!\n\n"
                        f"{EMOJI['arrow']} **Key:** `{data['username']}`\n"
                        f"{EMOJI['arrow']} **Application:** `{data['app_name']}`\n"
                        f"{EMOJI['arrow']} **Duration:** {dur_text}\n"
                        f"{EMOJI['arrow']} **Rank Tier:** `{data.get('subscription', 'default')}`\n"
                        f"{EMOJI['arrow']} **Expiry Date:** `{data.get('expires_at', 'Lifetime')}`\n"
                        f"{EMOJI['arrow']} **Dual Auth:** `Works with Key Login & User/Pass Login` {EMOJI['shield']}\n\n"
                        f"**━━━━━━━━━ KEY VAULT ━━━━━━━━━**\n"
                        f"{EMOJI['dot']} **`{data['username']}`**\n"
                        f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**"
                    ),
                    color=COLOR_BRAND
                )
            else:
                embed = discord.Embed(
                    title=f"{EMOJI['bot']}  CLIENT ACCOUNT CREATED",
                    description=(
                        f"### {EMOJI['tick']} User `{data['username']}` Created for `{data['app_name']}`\n\n"
                        f"{EMOJI['arrow']} **Username:** `{data['username']}`\n"
                        f"{EMOJI['arrow']} **Password:** `{password}`\n"
                        f"{EMOJI['arrow']} **Application:** `{data['app_name']}`\n"
                        f"{EMOJI['arrow']} **Subscription:** `{data['subscription']}`\n"
                        f"{EMOJI['arrow']} **Expires:** `{data['expires_at']}`\n"
                        f"{EMOJI['arrow']} **HWID Binding:** `Ready on 1st Login` {EMOJI['shield']}"
                    ),
                    color=COLOR_SUCCESS
                )
            embed.set_footer(text="Joyst Auth • Zero-Leak Security", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  USER CREATION NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to create user.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 5. /genplankey
@bot.tree.command(name="genplankey", description="👑 Owner: Generate Paid Developer Plan Upgrade Keys")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(count="Number of keys to generate (1-20)", plan="Target Developer Plan (Paid /)")
async def genplankey(interaction: discord.Interaction, count: int = 1, plan: str = "Paid"):
    await interaction.response.defer(ephemeral=False)
    payload = {
        "discord_id": str(interaction.user.id),
        "discord_username": str(interaction.user.name),
        "count": min(max(1, count), 20),
        "plan": plan.strip()
    }
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/genplankey", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            keys = data.get("keys", [])
            formatted_keys = "\n".join([f"{EMOJI['dot']} **`{k}`**" for k in keys])
            embed = discord.Embed(
                title=f"{EMOJI['crown']}  DEVELOPER PLAN UPGRADE KEYS",
                description=(
                    f"### {EMOJI['tick']} Generated `{len(keys)}` Plan Key(s) for `{data.get('plan', 'Paid')}` Tier\n\n"
                    f"{EMOJI['arrow']} **Target Plan:** `{data.get('plan', 'Paid')}`\n"
                    f"{EMOJI['arrow']} **Features:** `Unlimited Apps • Unlimited Users • Full Bot Access`\n\n"
                    f"**━━━━━━━━━ UPGRADE KEYS ━━━━━━━━━**\n"
                    f"{formatted_keys}\n"
                    f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**\n"
                    f"{EMOJI['arrow']} **How to Redeem:** `/upgrade [key]` or enter on website."
                ),
                color=COLOR_WARNING
            )
            embed.set_footer(text="Joyst Auth Master License System", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to generate plan keys.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 6. /upgrade
@bot.tree.command(name="upgrade", description="💎 Upgrade your Developer account to Paid Plan using a Key")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(key="Your Plan Upgrade Key")
async def upgrade_cmd(interaction: discord.Interaction, key: str):
    await interaction.response.defer(ephemeral=False)
    payload = {
        "discord_id": str(interaction.user.id),
        "discord_username": str(interaction.user.name),
        "plan_key": key.strip()
    }
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/upgradeplan", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['crown']}  ACCOUNT UPGRADED TO PAID TIER",
                description=(
                    f"### {EMOJI['wave']} Congratulations **@{data['developer']}**!\n\n"
                    f"{EMOJI['arrow']} **Developer:** `@{data['developer']}`\n"
                    f"{EMOJI['arrow']} **Plan Status:** `PAID / UNLIMITED` {EMOJI['crown']}\n"
                    f"{EMOJI['arrow']} **Max Applications:** `Unlimited (999,999)`\n"
                    f"{EMOJI['arrow']} **Max Clients:** `Unlimited (999,999)`\n"
                    f"{EMOJI['arrow']} **Discord Bot:** `Full Admin Unlocked` {EMOJI['shield']}"
                ),
                color=COLOR_SUCCESS
            )
            embed.set_footer(text="Joyst Auth • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  UPGRADE FAILED",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Invalid or already used Upgrade Key.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 7. /resethwid
@bot.tree.command(name="resethwid", description="🔄 Clear HWID lock for a client")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="Client username to reset", app="Optional: Application Name (leave empty for Dropdown)")
async def resethwid(interaction: discord.Interaction, username: str, app: Optional[str] = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        target_username=username.strip(),
        app_name=app.strip() if app else None
    )
    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("resethwid", payload, apps)
            await interaction.followup.send(f"{EMOJI['gear']} **Select target Application to reset HWID for `{username.strip()}`:**", view=view)
            return
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/resethwid", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['gear']}  HWID RESET COMPLETED",
                description=(
                    f"### {EMOJI['tick']} HWID lock for `{data['username']}` has been cleared!\n\n"
                    f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                    f"{EMOJI['arrow']} **Application:** `{data.get('app_name', app or 'App')}`\n"
                    f"{EMOJI['arrow']} **Binding Status:** `Ready for New Machine` {EMOJI['shield']}\n"
                    f"{EMOJI['dot']} Client will automatically lock to their next login device."
                ),
                color=COLOR_SUCCESS
            )
            embed.set_footer(text="Joyst Auth Security • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'User not found in your applications.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 8. /userinfo
@bot.tree.command(name="userinfo", description="🔍 Look up a registered client's profile, subscription & HWID")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="Username to inspect", app="Optional: Application Name (leave empty for Dropdown)")
async def userinfo(interaction: discord.Interaction, username: str, app: Optional[str] = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        target_username=username.strip(),
        app_name=app.strip() if app else None
    )
    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("userinfo", payload, apps)
            await interaction.followup.send(f"{EMOJI['bot']} **Select target Application to inspect `{username.strip()}`:**", view=view)
            return
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/userinfo", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            u = data["user"]
            status_text = f"**BANNED** {EMOJI['cross']}" if u["is_banned"] else f"**ACTIVE** {EMOJI['tick']}"
            embed = discord.Embed(
                title=f"{EMOJI['bot']}  CLIENTFILE: {u['username']}",
                description=(
                    f"{EMOJI['arrow']} **Application:** `{u['app_name']}`\n"
                    f"{EMOJI['arrow']} **Status:** {status_text}\n"
                    f"{EMOJI['arrow']} **Subscription:** `{u['subscription']}` (Lv.{u['level']})\n"
                    f"{EMOJI['arrow']} **Expires:** `{u['expires_at']}`\n"
                    f"{EMOJI['arrow']} **Last Login IP:** `{u['last_ip']}`\n"
                    f"{EMOJI['arrow']} **Bound HWID:** `{u['hwid'][:24]}...`" if len(u['hwid']) > 24 else f"{EMOJI['arrow']} **Bound HWID:** `{u['hwid']}`"
                ),
                color=COLOR_DANGER if u["is_banned"] else COLOR_SUCCESS
            )
            if u["is_banned"]:
                embed.add_field(name=f"{EMOJI['alert']} Ban Reason", value=f"`{u['ban_reason']}`", inline=False)
            embed.set_footer(text="Joyst Auth Database • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'User not found.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 9. /ban & /unban
@bot.tree.command(name="ban", description="🔨 Ban a client user from authenticating")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="User to ban", reason="Reason for ban", app="Optional: Application Name (leave empty for Dropdown)")
async def ban(interaction: discord.Interaction, username: str, reason: str = "Banned by Admin", app: Optional[str] = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        target_username=username.strip(),
        reason=reason.strip(),
        app_name=app.strip() if app else None
    )
    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("ban", payload, apps)
            await interaction.followup.send(f"{EMOJI['alert']} **Select target Application to ban `{username.strip()}`:**", view=view)
            return
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/ban", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  USER ACCOUNT BANNED",
                description=(
                    f"### {EMOJI['alert']} User `{data['username']}` Has Been Permanently Banned\n\n"
                    f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                    f"{EMOJI['arrow']} **Application:** `{data.get('app_name', app or 'App')}`\n"
                    f"{EMOJI['arrow']} **Reason:** `{data['reason']}`\n"
                    f"{EMOJI['dot']} All authentication attempts for this user will be rejected."
                ),
                color=COLOR_DANGER
            )
            embed.set_footer(text="Joyst Auth Shield • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to ban user.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

@bot.tree.command(name="unban", description="🔓 Unban a previously banned client user")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="User to unban", app="Optional: Application Name (leave empty for Dropdown)")
async def unban(interaction: discord.Interaction, username: str, app: Optional[str] = None):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        target_username=username.strip(),
        app_name=app.strip() if app else None
    )
    if not app:
        apps = fetch_developer_apps(interaction)
        if len(apps) > 1:
            view = AppSelectView("unban", payload, apps)
            await interaction.followup.send(f"{EMOJI['tick']} **Select target Application to unban `{username.strip()}`:**", view=view)
            return
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/unban", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['tick']}  USER UNBANNED",
                description=(
                    f"### {EMOJI['wave']} User `{data['username']}` Access Restored\n\n"
                    f"{EMOJI['arrow']} **Client:** `{data['username']}`\n"
                    f"{EMOJI['arrow']} **Application:** `{data.get('app_name', app or 'App')}`\n"
                    f"{EMOJI['arrow']} **Status:** `Authorized to Login` {EMOJI['shield']}"
                ),
                color=COLOR_SUCCESS
            )
            embed.set_footer(text="Joyst Auth Shield • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to unban user.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 10. /stats & /apps
@bot.tree.command(name="stats", description="📊 View live statistics of your applications, users, and licenses")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
async def stats(interaction: discord.Interaction):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(interaction)
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/stats", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            apps_list = data.get("apps_list", []) or []
            if len(apps_list) > 20:
                apps_preview = ", ".join(apps_list[:20]) + f" *(+{len(apps_list) - 20} more — run `/apps`)*"
            else:
                apps_preview = ", ".join(apps_list) or "None"
            if len(apps_preview) > 1200:
                apps_preview = apps_preview[:1150] + "... *(run `/apps` to view all)*"
            embed = discord.Embed(
                title=f"{EMOJI['loading']}  JOYST AUTH • DEVELOPER TELEMETRY",
                description=(
                    f"**Live Overview for Developer `@{data['developer']}`** (`{data['plan']}` Tier {EMOJI['crown']})\n"
                    f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n\n"
                    f"{EMOJI['arrow']} **Total Applications:** ` {data['total_apps']} ` ({apps_preview})\n"
                    f"{EMOJI['arrow']} **Total Registered Clients:** ` {data['total_users']} `\n"
                    f"{EMOJI['arrow']} **Total License Keys:** ` {data['total_keys']} `\n"
                    f"{EMOJI['arrow']} **Available (Unused) Keys:** ` {data['unused_keys']} ` {EMOJI['tick']}\n"
                    f"{EMOJI['arrow']} **Permanently Banned Users:** ` {data['banned_users']} ` {EMOJI['cross']}\n\n"
                    f"━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
                ),
                color=COLOR_INFO
            )
            embed.set_footer(text="Joyst Auth Zero-Leak Infrastructure • joystauth.cc", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to fetch telemetry.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

@bot.tree.command(name="apps", description="📱 View all Auth Applications linked to your workspace")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
async def apps_cmd(interaction: discord.Interaction):
    await interaction.response.defer(ephemeral=False)
    try:
        payload = get_bot_payload(interaction)
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/apps", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            apps = data.get("apps", [])
            dev_name = data.get("developer", interaction.user.name)
            view = AppsListView(apps, dev_name)
            if view.total_pages > 1:
                await interaction.followup.send(embed=view.build_embed(interaction), view=view, ephemeral=False)
            else:
                await interaction.followup.send(embed=view.build_embed(interaction), ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'No linked Developer account found. Run /link first.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

# 11. /addreseller & /addbalance
@bot.tree.command(name="addreseller", description="💼 Create a new Reseller with key credits balance")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="Reseller username", password="Password", balance="Initial Credits")
async def addreseller(interaction: discord.Interaction, username: str, password: str, balance: int = 50):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        reseller_username=username.strip(),
        reseller_password=password.strip(),
        balance=max(0, balance)
    )
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/addreseller", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['giveaway']}  RESELLER ACCOUNT CREATED",
                description=(
                    f"### {EMOJI['tick']} Reseller `@{data['reseller_username']}` is Active!\n\n"
                    f"{EMOJI['arrow']} **Reseller Username:** `@{data['reseller_username']}`\n"
                    f"{EMOJI['arrow']} **Initial Password:** `{password}`\n"
                    f"{EMOJI['arrow']} **Allotted Balance:** `{data['balance']} Key Credits`\n"
                    f"{EMOJI['arrow']} **Reseller Portal:** `https://joystauth.cc/reseller/login`"
                ),
                color=COLOR_PURPLE
            )
            embed.set_footer(text="Joyst Auth Reseller System", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to create reseller.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

@bot.tree.command(name="addbalance", description="💳 Top up key credits for an existing Reseller")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(username="Reseller username", credits="Credits to add")
async def addbalance(interaction: discord.Interaction, username: str, credits: int = 25):
    await interaction.response.defer(ephemeral=False)
    payload = get_bot_payload(
        interaction,
        reseller_username=username.strip(),
        amount=max(1, credits)
    )
    try:
        res = requests.post(f"{config['api_url']}/api/v1/admin/bot/addbalance", json=payload, timeout=15)
        data = parse_api_response(res)
        if res.status_code == 200 and data.get("success"):
            embed = discord.Embed(
                title=f"{EMOJI['tick']}  RESELLER BALANCE UPDATED",
                description=(
                    f"### {EMOJI['giveaway']} Added **+{data['added_amount']} Credits** to `@{data['reseller_username']}`\n\n"
                    f"{EMOJI['arrow']} **Reseller:** `@{data['reseller_username']}`\n"
                    f"{EMOJI['arrow']} **Added Amount:** `+{data['added_amount']} Keys`\n"
                    f"{EMOJI['arrow']} **New Total Balance:** `{data['new_balance']} Keys` {EMOJI['crown']}"
                ),
                color=COLOR_SUCCESS
            )
            embed.set_footer(text="Joyst Auth Reseller System", icon_url=interaction.user.display_avatar.url)
            await interaction.followup.send(embed=embed, ephemeral=False)
        else:
            embed = discord.Embed(
                title=f"{EMOJI['cross']}  NOTICE",
                description=f"> {EMOJI['alert']} `{data.get('detail', 'Failed to update balance.')}`",
                color=COLOR_WARNING
            )
            await interaction.followup.send(embed=embed, ephemeral=False)
    except Exception as e:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  CONNECTION ERROR",
            description=f"> {EMOJI['alert']} `{str(e)}`",
            color=COLOR_DANGER
        )
        await interaction.followup.send(embed=embed, ephemeral=False)

@bot.tree.command(name="maintenance", description="⏸️ Toggle Maintenance Mode for your App (Force-Blocks all EXEs)")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(state="Maintenance state", message="Optional custom maintenance notice")
@app_commands.choices(state=[
    app_commands.Choice(name="🚨 Activate Maintenance (Block all EXEs)", value="enable"),
    app_commands.Choice(name="🟢 Resume Online (Allow EXEs)", value="disable"),
    app_commands.Choice(name="🔄 Toggle State", value="toggle")
])
async def maintenance_cmd(interaction: discord.Interaction, state: str = "toggle", message: str = ""):
    apps, err = fetch_developer_apps_ex(interaction)
    if not apps:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  NO APPLICATIONS FOUND",
            description=f"> {EMOJI['alert']} `{err or 'No applications found. Please run /link [email_or_username] or create an app on joystauth.cc.'}`",
            color=COLOR_WARNING
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        return

    action_data = get_bot_payload(interaction, state=state, message=message.strip() if message else None)

    view = AppSelectView("maintenance", action_data, apps)
    await interaction.response.send_message("⚙️ **Select which Application to toggle Maintenance Mode:**", view=view, ephemeral=False)

@bot.tree.command(name="warning", description="🚨 Broadcast an Emergency Warning / Notice to all .exe client screens")
@app_commands.allowed_contexts(guilds=True, dms=True, private_channels=True)
@app_commands.allowed_installs(guilds=True, users=True)
@app_commands.describe(title="Warning Title / Heading", message="Notice text to show in client pop-up", severity="Severity level")
@app_commands.choices(severity=[
    app_commands.Choice(name="🚨 Critical / Ban Wave Alert (Red)", value="danger"),
    app_commands.Choice(name="⚠️ Maintenance / Patch Warning (Orange)", value="warning"),
    app_commands.Choice(name="ℹ️ Info Notice (Blue)", value="info"),
    app_commands.Choice(name="🟢 Status Update (Green)", value="success")
])
async def warning_cmd(interaction: discord.Interaction, title: str, message: str, severity: str = "danger"):
    apps, err = fetch_developer_apps_ex(interaction)
    if not apps:
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  NO APPLICATIONS FOUND",
            description=f"> {EMOJI['alert']} `{err or 'No applications found. Please run /link [email_or_username] or create an app on joystauth.cc.'}`",
            color=COLOR_WARNING
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        return

    action_data = get_bot_payload(interaction, title=title.strip(), message=message.strip(), type=severity)

    view = AppSelectView("warning", action_data, apps)
    await interaction.response.send_message("📢 **Select which Application to Broadcast this Warning to:**", view=view, ephemeral=False)


# ==================== STAFF ROLE CONFIGURATION COMMAND ====================
@bot.tree.command(name="setstaffrole", description="👑 Set or view the authorized Staff Role for Bot Commands in this server")
@app_commands.allowed_contexts(guilds=True, dms=False, private_channels=False)
@app_commands.describe(role="Select the Staff Role to grant bot management access to")
async def set_staff_role_cmd(interaction: discord.Interaction, role: discord.Role = None):
    # Only Guild Owner or Administrator can change this
    if not (interaction.user.id == interaction.guild.owner_id or interaction.user.guild_permissions.administrator):
        embed = discord.Embed(
            title=f"{EMOJI['cross']}  ACCESS DENIED",
            description=f"> {EMOJI['alert']} Only the **Server Owner** or **Administrators** can configure the Staff Role.",
            color=COLOR_DANGER
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)
        return

    if role:
        set_custom_staff_role_id(interaction.guild.id, role.id)
        embed = discord.Embed(
            title=f"{EMOJI['tick']}  STAFF ROLE CONFIGURED",
            description=(
                f"### {EMOJI['shield']} Staff Access Granted to `{role.name}`!\n\n"
                f"{EMOJI['arrow']} **Configured Role:** {role.mention} (`ID: {role.id}`)\n"
                f"{EMOJI['arrow']} **Privileges:** `Can run /genkey, /adduser, /ban, /unban, /resethwid, /stats without linking`\n"
                f"{EMOJI['arrow']} **Workspace:** `{interaction.guild.name}` (Linked to Server Developer)\n\n"
                f"**━━━━━━━━━━━━━━━━━━━━━━━━━━━━━**\n"
                f"{EMOJI['dot']} *Any member with {role.mention} can now immediately manage keys and users!*"
            ),
            color=COLOR_SUCCESS
        )
        await interaction.response.send_message(embed=embed, ephemeral=False)
    else:
        current_id = get_custom_staff_role_id(interaction.guild.id)
        role_text = f"<@&{current_id}>" if current_id else "*(Default: Any role containing 'Staff', 'Admin', 'Mod')*"
        embed = discord.Embed(
            title=f"{EMOJI['gear']}  CURRENT STAFF ROLE STATUS",
            description=(
                f"{EMOJI['arrow']} **Active Staff Role:** {role_text}\n"
                f"{EMOJI['arrow']} **Usage:** `/setstaffrole [role]` to assign a specific Discord role.\n\n"
                f"**Note:** Server Administrators and Server Owner always have staff privileges."
            ),
            color=COLOR_INFO
        )
        await interaction.response.send_message(embed=embed, ephemeral=True)

if __name__ == "__main__":
    token = os.environ.get("DISCORD_BOT_TOKEN") or config.get("token")
    if token and token != "":
        bot.run(token)
    else:
        print("[JOYST BOT] Please configure token via DISCORD_BOT_TOKEN environment variable or run_bot.bat")

def run_discord_bot():
    token = os.environ.get('DISCORD_BOT_TOKEN') or config.get('token')
    if token and token != 'YOUR_DISCORD_BOT_TOKEN_HERE':
        bot.run(token)
