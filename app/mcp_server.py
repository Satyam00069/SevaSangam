import os
import sys
from mcp.server.fastmcp import FastMCP

# Ensure the parent directory is in sys.path to resolve 'app.database'
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app import database

mcp = FastMCP("SevaSangam")

@mcp.tool()
def get_emergency_contacts() -> str:
    """Get critical emergency contact numbers for disaster response in India.
    
    Returns:
        A formatted text block listing various emergency services and contact numbers.
    """
    return (
        "SevaSangam Emergency Contacts:\n"
        "• National Disaster Response Force (NDRF): 011-23438087, 011-23438252\n"
        "• National Disaster Management Authority (NDMA): 011-26701728, Helpline: 1078\n"
        "• Police Control Room: 100\n"
        "• Fire Control Room: 101\n"
        "• Ambulance Control Room: 102\n"
        "• Central Disaster Management Command: 108"
    )

@mcp.tool()
def list_inventory() -> str:
    """List the current relief supplies (food, water, medicine, baby formula) available at all registered NGOs.
    
    Returns:
        A text table summary of current NGO stock levels.
    """
    try:
        items = database.get_inventory()
        if not items:
            return "No inventory records available."
        
        result = "Current Relief Supplies Stock:\n"
        for item in items:
            result += f"• {item['ngo_name']} — Item: {item['item_name']} | Quantity: {item['quantity']}\n"
        return result
    except Exception as e:
        return f"Error loading inventory database: {str(e)}"

@mcp.tool()
def get_ngo_connections() -> str:
    """Get the contact directory of all registered NGOs, including their coordinates, location names, and rescue specialities.
    
    Returns:
        A list of active NGOs in the rescue network.
    """
    try:
        ngos = database.get_ngos()
        if not ngos:
            return "No active NGOs are registered."
        
        result = "NGO Directory and Specializations:\n"
        for ngo in ngos:
            result += (
                f"• {ngo['name']}\n"
                f"  Location: {ngo['location']}\n"
                f"  Contact: {ngo['phone']}\n"
                f"  Speciality: {ngo['specialization']}\n"
            )
        return result
    except Exception as e:
        return f"Error loading NGO directory: {str(e)}"

@mcp.tool()
def update_inventory_item(ngo_name: str, item_name: str, quantity: int) -> str:
    """Update the quantity of a relief supply item in the inventory for a specific NGO.
    
    Args:
        ngo_name: The name of the NGO (e.g. 'Mumbai Relief Foundation', 'Caring Hearts India').
        item_name: The item category (e.g. 'food', 'water', 'baby_formula', 'medicine').
        quantity: The new stock count. Must be >= 0.
        
    Returns:
        A confirmation status message.
    """
    try:
        if quantity < 0:
            return "Failed: Quantity cannot be less than 0."
        
        # Normalize item name
        item_name = item_name.strip().lower()
        database.update_inventory_item(ngo_name, item_name, quantity)
        return f"Success: Updated {item_name} inventory to {quantity} for {ngo_name}."
    except Exception as e:
        return f"Failed to update database: {str(e)}"

if __name__ == "__main__":
    mcp.run()
