const express = require("express");
const path = require("path");
const fs = require("fs");
const router = express.Router();
const volunteerData = require('../volunteerData.json');
const dehradunVolunteers = require('../dehradunVolunteers.json');
const safeZonalData = require('../safeZonalData.json');

router.get("/map", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/map.html"));
});

router.get("/volunteer-dashboard", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/volunteer-dashboard.html"));
});

router.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "../public/index.html"));
});

router.get("/api/volunteers", (req, res) => {
    res.json(volunteerData);
});

router.get("/api/volunteers/dehradun", (req, res) => {
    res.json(dehradunVolunteers);
});
router.get("/api/volunteers/:id", (req, res) => {
    const volunteerId = req.params.id;
    const volunteer = volunteerData.find(v => v.id === parseInt(volunteerId));
    if (volunteer) {
        res.json(volunteer);
    } else {
        res.status(404).json({ message: "Volunteer not found" });
    }
});

router.get("/api/safety-zones", (req, res) => {
    res.json(safeZonalData);
});

router.get("/api/safety-zones/:city", (req, res) => {
    const city = req.params.city;
    if (safeZonalData[city]) {
        res.json(safeZonalData[city]);
    } else {
        res.status(404).json({ message: "City not found" });
    }
});

router.get("/api/volunteers/nearby", (req, res) => {
    const { lat, lng, radius = 10, city } = req.query; // radius in km, default 10km
    
    if (!lat || !lng) {
        return res.status(400).json({ message: "Latitude and longitude are required" });
    }
    
    // Use Dehradun volunteers if city is specified as Dehradun
    const volunteersToSearch = (city && city.toLowerCase() === 'dehradun') ? dehradunVolunteers : volunteerData;
    
    const nearbyVolunteers = volunteersToSearch
        .filter(v => v.available)
        .map(v => ({
            ...v,
            distance: getDistance(parseFloat(lat), parseFloat(lng), v.lat, v.lng)
        }))
        .filter(v => v.distance <= radius)
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 5); // Return top 5 nearest volunteers
    
    res.json(nearbyVolunteers);
});

router.get("/api/volunteers/zone/:zoneId", (req, res) => {
    const { zoneId } = req.params;
    const { city } = req.query;
    
    // Find the zone in the safety data
    let targetZone = null;
    if (city && safeZonalData[city]) {
        targetZone = safeZonalData[city].find(zone => zone.id === parseInt(zoneId));
    }
    
    if (!targetZone) {
        return res.status(404).json({ message: "Zone not found" });
    }
    
    // Use Dehradun volunteers if city is Dehradun
    const volunteersToSearch = (city && city.toLowerCase() === 'dehradun') ? dehradunVolunteers : volunteerData;
    
    const nearbyVolunteers = volunteersToSearch
        .filter(v => v.available)
        .map(v => ({
            ...v,
            distance: getDistance(targetZone.latitude, targetZone.longitude, v.lat, v.lng)
        }))
        .filter(v => v.distance <= 5) // Within 5km of the zone
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 3); // Return top 3 nearest volunteers
    
    res.json({
        zone: targetZone,
        nearbyVolunteers: nearbyVolunteers
    });
});

const dataFile = path.join(__dirname, 'volunteerData.json');

function readVolunteers() {
    return JSON.parse(fs.readFileSync(dataFile));
}
function writeVolunteers(volunteers) {
    fs.writeFileSync(dataFile, JSON.stringify(volunteers, null, 2));
}
function getDistance(lat1, lng1, lat2, lng2) {
    function toRad(x) { return x * Math.PI / 180; }
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

router.post('/api/sos', (req, res) => {
    try {
        // Check if request body exists
        if (!req.body) {
            return res.status(400).json({ message: 'Request body is missing' });
        }
        
        const { lat, lng, city } = req.body;
        
        // Validate required parameters
        if (!lat || !lng) {
            return res.status(400).json({ message: 'Latitude and longitude are required' });
        }
        
        // Use Dehradun volunteers if city is specified as Dehradun
        let volunteers = [];
        if (city && city.toLowerCase() === 'dehradun') {
            volunteers = dehradunVolunteers;
        } else {
            volunteers = readVolunteers();
        }
        
        let availableVolunteers = volunteers.filter(v => v.available);
        if (availableVolunteers.length === 0)
            return res.status(404).json({ message: 'No volunteers available' });

        let nearest = null, minDist = Infinity;
        availableVolunteers.forEach(vol => {
            const dist = getDistance(lat, lng, vol.lat, vol.lng);
            if (dist < minDist) { minDist = dist; nearest = vol; }
        });
        
        // Mark found volunteer as unavailable (only for main volunteer data, not Dehradun)
        if (!city || city.toLowerCase() !== 'dehradun') {
            volunteers = volunteers.map(v =>
                v.id === nearest.id ? { ...v, available: false } : v
            );
            writeVolunteers(volunteers);
        }

        res.json({
            message: 'Volunteer assigned',
            volunteer: nearest
        });
    } catch (error) {
        console.error('SOS Error:', error);
        res.status(500).json({ message: 'Internal server error' });
    }
});

// Optional: reset volunteers for demo
router.post('/reset-volunteers', (req, res) => {
    let volunteers = readVolunteers();
    volunteers = volunteers.map(v => ({ ...v, available: true }));
    writeVolunteers(volunteers);
    res.json({ message: 'All volunteers reset to available' });
});

module.exports = router;