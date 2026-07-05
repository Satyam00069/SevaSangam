// App State
let activeTab = 'citizen';
let currentSessionId = 'session_' + Math.random().toString(36).substring(2, 9);
let pendingHelpPayload = null;
let activeInterrupt = null;

// On Page Load
document.addEventListener("DOMContentLoaded", () => {
    loadNgoDirectory();
    loadInventory();
    loadHelpRequests();
    
    // Auto-refresh data every 10 seconds for the NGO board
    setInterval(() => {
        if (activeTab === 'ngo') {
            loadInventory();
            loadHelpRequests();
        }
    }, 10000);
});

// Tab Switching
function switchTab(tab) {
    activeTab = tab;
    
    // Toggle active classes on buttons
    document.getElementById('btn-citizen').classList.toggle('active', tab === 'citizen');
    document.getElementById('btn-ngo').classList.toggle('active', tab === 'ngo');
    
    // Toggle active sections
    document.getElementById('section-citizen').classList.toggle('active', tab === 'citizen');
    document.getElementById('section-ngo').classList.toggle('active', tab === 'ngo');
    
    if (tab === 'ngo') {
        loadNgoDirectory();
        loadInventory();
        loadHelpRequests();
    }
}

// Geolocation Fetching
function fetchCoordinates() {
    const statusText = document.getElementById("loc-status");
    statusText.innerText = "Accessing GPS...";
    statusText.style.color = "var(--color-neon-blue)";
    
    if (!navigator.geolocation) {
        statusText.innerText = "Geolocation not supported.";
        statusText.style.color = "var(--color-neon-red)";
        return;
    }
    
    navigator.geolocation.getCurrentPosition(
        (position) => {
            document.getElementById("help-lat").value = position.coords.latitude.toFixed(6);
            document.getElementById("help-lng").value = position.coords.longitude.toFixed(6);
            statusText.innerText = "Location fetched successfully.";
            statusText.style.color = "var(--color-neon-green)";
        },
        (error) => {
            statusText.innerText = "Error: " + error.message;
            statusText.style.color = "var(--color-neon-red)";
            // Fallback default coordinates (Mumbai center)
            document.getElementById("help-lat").value = "19.0760";
            document.getElementById("help-lng").value = "72.8777";
            statusText.innerText = "Using default city center coordinates.";
            statusText.style.color = "var(--color-neon-orange)";
        }
    );
}

// Chat with Seva AI
async function sendChatMessage() {
    const chatInput = document.getElementById("chat-input");
    const query = chatInput.value.trim();
    if (!query) return;
    
    // Append User message
    appendMessage(query, 'user-msg', 'You');
    chatInput.value = "";
    
    // Show bot typing placeholder
    const typingId = appendMessage("Thinking...", 'bot-msg', 'Seva AI');
    
    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: query,
                session_id: currentSessionId
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            // Update typing placeholder with actual response
            const typingElem = document.getElementById(typingId);
            typingElem.innerHTML = `<strong>Seva AI:</strong> ${data.response.replace(/\n/g, '<br>')}`;
            
            // Handle if chat returned a coordination action interrupt
            if (data.interrupt) {
                activeInterrupt = data.interrupt;
                showVerificationOverlay(data.interrupt.message);
            }
        } else {
            document.getElementById(typingId).innerHTML = `<strong>Seva AI:</strong> Error: ${data.detail || 'Internal error'}`;
        }
    } catch (e) {
        document.getElementById(typingId).innerHTML = `<strong>Seva AI:</strong> Failed to connect. Check server status.`;
    }
}

function handleChatKey(event) {
    if (event.key === "Enter") {
        sendChatMessage();
    }
}

function appendMessage(text, className, author) {
    const chatBox = document.getElementById("chat-box");
    const msgId = 'msg_' + Date.now();
    const msgDiv = document.createElement("div");
    msgDiv.id = msgId;
    msgDiv.className = `message ${className}`;
    msgDiv.innerHTML = `<strong>${author}:</strong> ${text}`;
    chatBox.appendChild(msgDiv);
    chatBox.scrollTop = chatBox.scrollHeight;
    return msgId;
}

// Submit Help Request Workflow
async function submitHelpRequest(event) {
    event.preventDefault();
    
    const name = document.getElementById("help-name").value;
    const phone = document.getElementById("help-phone").value;
    const latitude = parseFloat(document.getElementById("help-lat").value);
    const longitude = parseFloat(document.getElementById("help-lng").value);
    const items = document.getElementById("help-items").value;
    const description = document.getElementById("help-desc").value;
    
    if (isNaN(latitude) || isNaN(longitude)) {
        alert("Please fetch or enter location coordinates first.");
        return;
    }
    
    pendingHelpPayload = {
        action: "register_help",
        name,
        phone,
        latitude,
        longitude,
        items,
        description,
        session_id: currentSessionId
    };
    
    // Call backend workflow API to trigger agent evaluation
    try {
        const response = await fetch("/api/workflow", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(pendingHelpPayload)
        });
        
        const data = await response.json();
        if (response.ok) {
            if (data.interrupt) {
                activeInterrupt = data.interrupt;
                showVerificationOverlay(data.interrupt.message);
            } else {
                alert(data.response || "Help request submitted successfully.");
                resetHelpForm();
            }
        } else {
            alert("Error submitting request: " + (data.detail || "Unknown error"));
        }
    } catch (e) {
        alert("Failed to connect to the server.");
    }
}

function showVerificationOverlay(message) {
    const overlay = document.getElementById("verify-overlay");
    const detailsDiv = document.getElementById("verify-details");
    
    // Format message break-lines
    detailsDiv.innerHTML = message.replace(/\n/g, '<br>');
    overlay.classList.add("active");
}

async function confirmVerification(decision) {
    const overlay = document.getElementById("verify-overlay");
    overlay.classList.remove("active");
    
    if (!activeInterrupt) return;
    
    try {
        // Send YES or NO to resume workflow session
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                message: decision,
                session_id: currentSessionId
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            alert(data.response || "Workflow updated.");
            if (decision === 'YES') {
                resetHelpForm();
                loadHelpRequests();
            }
        } else {
            alert("Error confirming request: " + (data.detail || "Unknown error"));
        }
    } catch (e) {
        alert("Failed to send verification response.");
    } finally {
        activeInterrupt = null;
        pendingHelpPayload = null;
    }
}

function resetHelpForm() {
    document.getElementById("help-request-form").reset();
    document.getElementById("loc-status").innerText = "";
}

// Fetch and load NGO directory list
async function loadNgoDirectory() {
    const listDiv = document.getElementById("ngo-directory");
    try {
        const response = await fetch("/api/ngos");
        const data = await response.json();
        
        if (!response.ok) throw new Error();
        
        listDiv.innerHTML = "";
        data.forEach(ngo => {
            const card = document.createElement("div");
            card.className = "ngo-card";
            card.innerHTML = `
                <h3>${ngo.name}</h3>
                <p><i class="fa-solid fa-map-location-dot"></i> ${ngo.location}</p>
                <p><i class="fa-solid fa-phone"></i> ${ngo.phone}</p>
                <p><i class="fa-solid fa-hand-holding-hand"></i> Speciality: ${ngo.specialization}</p>
            `;
            listDiv.appendChild(card);
        });
    } catch (e) {
        listDiv.innerHTML = `<div class="text-danger p-3"><i class="fa-solid fa-circle-xmark"></i> Failed to load directory.</div>`;
    }
}

// Fetch and load Inventory stock levels
async function loadInventory() {
    const listBody = document.getElementById("inventory-list");
    try {
        const response = await fetch("/api/inventory");
        const data = await response.json();
        
        if (!response.ok) throw new Error();
        
        listBody.innerHTML = "";
        data.forEach(item => {
            let stockClass = "stock-high";
            if (item.quantity < 30) stockClass = "stock-low";
            else if (item.quantity < 100) stockClass = "stock-medium";
            
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${item.ngo_name}</strong></td>
                <td><span class="text-capitalize">${item.item_name}</span></td>
                <td><span class="stock-tag ${stockClass}">${item.quantity} units</span></td>
                <td>
                    <button class="btn-icon" onclick="adjustQty('${item.ngo_name}', '${item.item_name}', ${item.quantity + 10})"><i class="fa-solid fa-circle-plus"></i> +10</button>
                    <button class="btn-icon" onclick="adjustQty('${item.ngo_name}', '${item.item_name}', ${Math.max(0, item.quantity - 10)})"><i class="fa-solid fa-circle-minus"></i> -10</button>
                </td>
            `;
            listBody.appendChild(tr);
        });
    } catch (e) {
        listBody.innerHTML = `<tr><td colspan="4" class="text-center text-danger">Failed to load inventory.</td></tr>`;
    }
}

// Quick adjust quantity in inventory
async function adjustQty(ngoName, itemName, qty) {
    try {
        const response = await fetch("/api/workflow", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                action: "update_inventory",
                ngo_name: ngoName,
                item_name: itemName,
                quantity: qty,
                session_id: currentSessionId
            })
        });
        
        const data = await response.json();
        if (response.ok) {
            loadInventory();
        } else {
            alert("Error adjusting inventory: " + (data.detail || "Unknown error"));
        }
    } catch (e) {
        alert("Failed to contact server.");
    }
}

// Update Inventory via Form
async function updateInventory(event) {
    event.preventDefault();
    const ngoName = document.getElementById("update-ngo").value;
    const itemName = document.getElementById("update-item").value;
    const qty = parseInt(document.getElementById("update-qty").value);
    
    await adjustQty(ngoName, itemName, qty);
}

// Fetch and load Help Requests list
async function loadHelpRequests() {
    const listBody = document.getElementById("citizen-requests-list");
    try {
        const response = await fetch("/api/requests");
        const data = await response.json();
        
        if (!response.ok) throw new Error();
        
        listBody.innerHTML = "";
        if (data.length === 0) {
            listBody.innerHTML = `<tr><td colspan="8" class="text-center text-secondary">No active emergency help requests found.</td></tr>`;
            return;
        }
        
        data.forEach(req => {
            const date = new Date(req.created_at + "Z").toLocaleString();
            
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><code>#${req.id}</code></td>
                <td><strong>${req.name}</strong></td>
                <td><a href="tel:${req.phone}" class="text-neon">${req.phone}</a></td>
                <td><code>${req.latitude.toFixed(4)}, ${req.longitude.toFixed(4)}</code></td>
                <td><span class="badge" style="border-color: var(--color-neon-orange); color: var(--color-neon-orange); background: transparent;">${req.items}</span></td>
                <td>${req.description || '<span class="text-secondary">No details</span>'}</td>
                <td><small>${date}</small></td>
                <td><span class="status-badge status-pending">${req.status}</span></td>
            `;
            listBody.appendChild(tr);
        });
    } catch (e) {
        listBody.innerHTML = `<tr><td colspan="8" class="text-center text-danger">Failed to load rescue requests list.</td></tr>`;
    }
}
