import sqlite3
import os

DB_PATH = os.path.join(os.path.dirname(__file__), "..", "sevasangam.db")

def get_db_connection():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # 1. Create Help Requests Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS help_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        latitude REAL NOT NULL,
        longitude REAL NOT NULL,
        items TEXT NOT NULL,
        description TEXT,
        status TEXT DEFAULT 'PENDING',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
    """)
    
    # 2. Create NGO Directory Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS ngos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        phone TEXT NOT NULL,
        location TEXT NOT NULL,
        specialization TEXT NOT NULL
    )
    """)
    
    # 3. Create Inventory Table
    cursor.execute("""
    CREATE TABLE IF NOT EXISTS inventory (
        ngo_name TEXT NOT NULL,
        item_name TEXT NOT NULL,
        quantity INTEGER DEFAULT 0,
        PRIMARY KEY (ngo_name, item_name)
    )
    """)
    
    # Insert default NGOs if empty
    cursor.execute("SELECT COUNT(*) FROM ngos")
    if cursor.fetchone()[0] == 0:
        default_ngos = [
            ("Mumbai Relief Foundation", "+91 98765 43210", "Dharavi, Mumbai", "Food & Water Distribution"),
            ("Caring Hearts India", "+91 87654 32109", "Chembur, Mumbai", "Baby Care & Medical Relief"),
            ("Seva NGO Hub", "+91 76543 21098", "Andheri, Mumbai", "Disaster Rescue & Medics")
        ]
        cursor.executemany("INSERT INTO ngos (name, phone, location, specialization) VALUES (?, ?, ?, ?)", default_ngos)
        
        # Insert initial inventories
        initial_inventory = [
            ("Mumbai Relief Foundation", "food", 150),
            ("Mumbai Relief Foundation", "water", 200),
            ("Mumbai Relief Foundation", "baby_formula", 20),
            ("Mumbai Relief Foundation", "medicine", 10),
            ("Caring Hearts India", "food", 50),
            ("Caring Hearts India", "water", 50),
            ("Caring Hearts India", "baby_formula", 120),
            ("Caring Hearts India", "medicine", 80),
            ("Seva NGO Hub", "food", 30),
            ("Seva NGO Hub", "water", 100),
            ("Seva NGO Hub", "baby_formula", 15),
            ("Seva NGO Hub", "medicine", 150)
        ]
        cursor.executemany("INSERT OR REPLACE INTO inventory (ngo_name, item_name, quantity) VALUES (?, ?, ?)", initial_inventory)
        
    conn.commit()
    conn.close()

# Initialize DB on import
init_db()

# DB Helper Functions
def add_help_request(name, phone, latitude, longitude, items, description):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO help_requests (name, phone, latitude, longitude, items, description) VALUES (?, ?, ?, ?, ?, ?)",
        (name, phone, latitude, longitude, items, description)
    )
    conn.commit()
    request_id = cursor.lastrowid
    conn.close()
    return request_id

def get_help_requests():
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM help_requests ORDER BY created_at DESC").fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_ngos():
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM ngos").fetchall()
    conn.close()
    return [dict(r) for r in rows]

def get_inventory():
    conn = get_db_connection()
    rows = conn.execute("SELECT * FROM inventory").fetchall()
    conn.close()
    return [dict(r) for r in rows]

def update_inventory_item(ngo_name, item_name, quantity):
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute(
        "INSERT OR REPLACE INTO inventory (ngo_name, item_name, quantity) VALUES (?, ?, ?)",
        (ngo_name, item_name, quantity)
    )
    conn.commit()
    conn.close()
