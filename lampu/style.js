// Simple 4-way traffic light controller
const phases = [
    { name: 'ns-green', duration: 8 },
    { name: 'ns-yellow', duration: 3 },
    { name: 'ew-green', duration: 8 },
    { name: 'ew-yellow', duration: 3 }
];

let speed = 1;
let running = true;
let phaseIndex = 0;
let timer = null;
const BASE_TRAVEL = 4.0;
const MIN_CROSS = 1.0;

// Statistics
let totalCarsSpawned = 0;
let carsCompleted = 0;

// Car management
const carsLayer = () => document.querySelector('.cars');
const laneCounters = {
    'north-to-south': 0,
    'south-to-north': 0,
    'west-to-east': 0,
    'east-to-west': 0
};

const activeCars = new Set();
const MAX_QUEUE = 4;
const MAX_ACTIVE_CARS = 20;
const approaches = ['north-to-south','south-to-north','west-to-east','east-to-west'];
let spawnIntervalId = null;

// Store car movement timeouts
const carMovementTimeouts = new Map();

function travelDurationSeconds() {
    return Math.max(MIN_CROSS, BASE_TRAVEL / (speed || 1));
}

function setLight(dir, color) {
    const el = document.querySelector('.traffic.' + dir);
    if (!el) return;
    el.querySelectorAll('.bulb').forEach(b => b.classList.remove('active'));
    if (color) {
        const bulb = el.querySelector(`.bulb.${color}`);
        if (bulb) bulb.classList.add('active');
    }
}

function applyPhase(phaseName) {
    console.log('🟢 Applying phase:', phaseName);
    ['north','south','east','west'].forEach(d => setLight(d, null));

    if (phaseName === 'ns-green') {
        setLight('north','green');
        setLight('south','green');
        setLight('east', 'red');
        setLight('west', 'red');
        // Release cars for NS direction
        releaseCarsForDirection(['north-to-south', 'south-to-north']);
    } else if (phaseName === 'ns-yellow') {
        setLight('north','yellow');
        setLight('south','yellow');
        setLight('east', 'red');
        setLight('west', 'red');
        // Allow cars that are already crossing to continue
        // But don't release new cars
    } else if (phaseName === 'ew-green') {
        setLight('east','green');
        setLight('west','green');
        setLight('north', 'red');
        setLight('south', 'red');
        // Release cars for EW direction
        releaseCarsForDirection(['west-to-east', 'east-to-west']);
    } else if (phaseName === 'ew-yellow') {
        setLight('east','yellow');
        setLight('west','yellow');
        setLight('north', 'red');
        setLight('south', 'red');
    }
    
    updateStatistics();
}

function releaseCarsForDirection(directions) {
    console.log(`🎯 Releasing cars for directions: ${directions.join(', ')}`);
    
    directions.forEach(dir => {
        const waitingCars = Array.from(carsLayer().querySelectorAll(`.car.waiting.${dir}`));
        
        waitingCars.forEach((car, index) => {
            // Stagger the release slightly for each car
            setTimeout(() => {
                if (car.parentNode && isDirectionGreen(dir) && !car.classList.contains('go')) {
                    console.log(`🚗 Releasing waiting car: ${dir}`);
                    startCarMovement(car, dir);
                }
            }, index * 300); // 300ms delay between each car
        });
    });
}

function startCarMovement(car, direction) {
    if (!car || !car.parentNode) return;
    
    // Remove from queue
    car.classList.remove('waiting');
    car.classList.remove('pos-0', 'pos-1', 'pos-2', 'pos-3');
    car.classList.add('go', 'moving');
    
    // Start movement
    moveCarToIntersection(car, direction);
    
    // Update queue positions for remaining cars
    refreshQueuePositions(direction);
}

function startCycle() {
    clearTimeout(timer);
    const phase = phases[phaseIndex];
    console.log(`🔄 Starting phase: ${phase.name} for ${phase.duration/speed} seconds`);
    applyPhase(phase.name);
    timer = setTimeout(() => {
        phaseIndex = (phaseIndex + 1) % phases.length;
        if (running) startCycle();
    }, phase.duration * 1000 / speed);
}

function isDirectionGreen(direction) {
    const phase = phases[phaseIndex].name;
    
    if (direction.includes('north') || direction.includes('south')) {
        return phase === 'ns-green';
    } else if (direction.includes('west') || direction.includes('east')) {
        return phase === 'ew-green';
    }
    return false;
}

function isDirectionYellow(direction) {
    const phase = phases[phaseIndex].name;
    
    if (direction.includes('north') || direction.includes('south')) {
        return phase === 'ns-yellow';
    } else if (direction.includes('west') || direction.includes('east')) {
        return phase === 'ew-yellow';
    }
    return false;
}

function isDirectionRed(direction) {
    return !isDirectionGreen(direction) && !isDirectionYellow(direction);
}

// Statistics functions
function updateStatistics() {
    const layer = carsLayer();
    if (!layer) return;
    
    const totalCars = layer.querySelectorAll('.car').length;
    const queuedCars = layer.querySelectorAll('.car.waiting').length;
    const movingCars = layer.querySelectorAll('.car.go').length;
    
    document.getElementById('totalCars').textContent = totalCars;
    document.getElementById('queuedCars').textContent = queuedCars;
    document.getElementById('movingCars').textContent = movingCars;
}

function incrementCompletedCars() {
    carsCompleted++;
}

/* --- Car spawning and control --- */

function getAxisForDirection(direction) {
    if (!direction) return null;
    if (direction.includes('north') || direction.includes('south')) return 'ns';
    if (direction.includes('west') || direction.includes('east')) return 'ew';
    return null;
}

function spawnCar(direction) {
    const layer = carsLayer();
    if (!layer) {
        console.error('Cars layer not found!');
        return;
    }

    const waitingCount = layer.querySelectorAll(`.car.waiting.${direction}`).length;
    if (waitingCount >= MAX_QUEUE) {
        console.log(`🚫 Queue full for ${direction}`);
        return;
    }

    const totalCars = layer.querySelectorAll('.car').length;
    if (totalCars >= MAX_ACTIVE_CARS) {
        console.log(`🚫 Max active cars reached: ${totalCars}`);
        return;
    }

    const car = document.createElement('div');
    car.className = `car ${direction}`;
    car.dataset.direction = direction;
    car.dataset.id = Date.now() + Math.random();
    
    const inner = document.createElement('div');
    inner.className = 'inner';
    
    // Warna berdasarkan lane
    const lane = laneCounters[direction] % 2;
    const color = lane === 0 ? '#ff4d4d' : '#4da6ff';
    inner.style.background = color;
    
    car.appendChild(inner);
    car.classList.add('lane-' + lane);
    laneCounters[direction] = laneCounters[direction] + 1;
    totalCarsSpawned++;

    layer.appendChild(car);
    console.log(`🚗 Car spawned: ${direction} lane-${lane} (ID: ${car.dataset.id})`);

    // Always start by approaching the intersection
    approachIntersection(car, direction);

    updateStatistics();

    // Safety cleanup
    const safetyTimeout = setTimeout(() => { 
        if (car && car.parentNode) {
            console.log(`🧹 Safety cleanup: ${direction}`);
            activeCars.delete(car.dataset.id);
            carMovementTimeouts.delete(car.dataset.id);
            car.remove();
            updateStatistics();
        }
    }, (travelDurationSeconds() * 3000) + 15000);

    carMovementTimeouts.set(car.dataset.id, safetyTimeout);
}

function approachIntersection(car, direction) {
    if (!car || !car.parentNode) return;
    
    console.log(`🛣️ Car approaching intersection: ${direction}`);
    
    // Set initial position far away
    let startPos, approachPos, property;
    const approachDistance = 300; // Distance from far away to queue position
    
    switch(direction) {
        case 'north-to-south':
            startPos = '-300px';
            approachPos = 'calc(50% - 160px)';
            property = 'top';
            if (car.classList.contains('lane-0')) {
                car.style.left = 'calc(50% - 35px)';
            } else {
                car.style.left = 'calc(50% + 5px)';
            }
            car.style.top = startPos;
            break;
            
        case 'south-to-north':
            startPos = 'calc(100% + 300px)';
            approachPos = 'calc(50% + 140px)';
            property = 'top';
            if (car.classList.contains('lane-0')) {
                car.style.left = 'calc(50% - 35px)';
            } else {
                car.style.left = 'calc(50% + 5px)';
            }
            car.style.top = startPos;
            break;
            
        case 'west-to-east':
            startPos = '-300px';
            approachPos = 'calc(50% - 160px)';
            property = 'left';
            if (car.classList.contains('lane-0')) {
                car.style.top = 'calc(50% - 25px)';
            } else {
                car.style.top = 'calc(50% + 5px)';
            }
            car.style.left = startPos;
            break;
            
        case 'east-to-west':
            startPos = 'calc(100% + 300px)';
            approachPos = 'calc(50% + 140px)';
            property = 'left';
            if (car.classList.contains('lane-0')) {
                car.style.top = 'calc(50% - 25px)';
            } else {
                car.style.top = 'calc(50% + 5px)';
            }
            car.style.left = startPos;
            break;
    }
    
    // Force reflow
    car.offsetHeight;
    
    // Approach the intersection
    const approachDuration = travelDurationSeconds() * 1.5;
    car.style.transition = `${property} ${approachDuration}s ease-in`;
    
    if (property === 'top') {
        car.style.top = approachPos;
    } else {
        car.style.left = approachPos;
    }
    
    // When car reaches the intersection, check traffic light
    const onApproachEnd = () => {
        car.removeEventListener('transitionend', onApproachEnd);
        
        if (!car.parentNode) return;
        
        console.log(`🚥 Car reached intersection: ${direction}`);
        
        // Check if the car can go immediately or needs to wait
        if (isDirectionGreen(direction)) {
            console.log(`🚦 Car going immediately: ${direction}`);
            startCarMovement(car, direction);
        } else {
            console.log(`⏳ Car queued: ${direction}`);
            enqueueCar(car);
        }
    };

    car.addEventListener('transitionend', onApproachEnd);
}

function moveCarToIntersection(car, direction) {
    if (!car || !car.parentNode) {
        console.error('❌ Invalid car or car not in DOM:', direction);
        return;
    }
    
    console.log(`▶️ Moving car through intersection: ${direction}`);
    
    // Track active car
    activeCars.add(car.dataset.id);
    
    // Remove any waiting classes
    car.classList.remove('waiting', 'pos-0', 'pos-1', 'pos-2', 'pos-3');
    car.classList.add('go', 'moving');
    
    // Reset transition
    car.style.transition = 'none';
    
    // Set positions for crossing the intersection
    let startPos, endPos, property;
    const crossDistance = 700; // Distance to cross the entire view
    
    switch(direction) {
        case 'north-to-south':
            startPos = 'calc(50% - 160px)';
            endPos = 'calc(100% + 300px)';
            property = 'top';
            break;
            
        case 'south-to-north':
            startPos = 'calc(50% + 140px)';
            endPos = '-300px';
            property = 'top';
            break;
            
        case 'west-to-east':
            startPos = 'calc(50% - 160px)';
            endPos = 'calc(100% + 300px)';
            property = 'left';
            break;
            
        case 'east-to-west':
            startPos = 'calc(50% + 140px)';
            endPos = '-300px';
            property = 'left';
            break;
    }
    
    // Set current position
    if (property === 'top') {
        car.style.top = startPos;
    } else {
        car.style.left = startPos;
    }
    
    // Force reflow
    car.offsetHeight;
    
    // Apply movement transition
    const crossDuration = travelDurationSeconds();
    car.style.transition = `${property} ${crossDuration}s ease-out`;
    
    // Set final position
    if (property === 'top') {
        car.style.top = endPos;
    } else {
        car.style.left = endPos;
    }
    
    console.log(`🎬 Car crossing intersection: ${direction} from ${startPos} to ${endPos}`);

    // Handle completion
    const onTransitionEnd = () => {
        console.log(`✅ Car completed journey: ${direction} (ID: ${car.dataset.id})`);
        car.removeEventListener('transitionend', onTransitionEnd);
        
        // Remove from active cars and timeouts
        activeCars.delete(car.dataset.id);
        const timeoutId = carMovementTimeouts.get(car.dataset.id);
        if (timeoutId) {
            clearTimeout(timeoutId);
            carMovementTimeouts.delete(car.dataset.id);
        }
        
        // Remove car from DOM
        if (car.parentNode) {
            car.remove();
            console.log(`🗑️ Car removed from DOM: ${direction}`);
            incrementCompletedCars();
        }
        
        updateStatistics();
    };

    car.addEventListener('transitionend', onTransitionEnd);

    // Safety timeout
    const safetyTimeout = setTimeout(() => {
        if (car.parentNode) {
            console.log(`⏰ Safety timeout - removing car: ${direction}`);
            car.removeEventListener('transitionend', onTransitionEnd);
            activeCars.delete(car.dataset.id);
            carMovementTimeouts.delete(car.dataset.id);
            car.remove();
            incrementCompletedCars();
            updateStatistics();
        }
    }, (crossDuration * 1000) + 2000);

    carMovementTimeouts.set(car.dataset.id, safetyTimeout);
}

function enqueueCar(car) {
    const layer = carsLayer();
    if (!layer) return;
    const dir = car.dataset.direction;
    
    const existing = Array.from(layer.querySelectorAll(`.car.waiting.${dir}`));
    const idx = Math.min(existing.length, MAX_QUEUE - 1);
    
    car.classList.add('waiting');
    car.classList.forEach(cl => { 
        if (cl.startsWith('pos-')) car.classList.remove(cl); 
    });
    car.classList.add(`pos-${idx}`);
    
    // Set queue position immediately
    setCarQueuePosition(car, dir, idx);
    
    console.log(`📥 Car enqueued at position ${idx} for direction: ${dir}`);
    refreshQueuePositions(dir);
    updateStatistics();
}

function setCarQueuePosition(car, direction, position) {
    const posClasses = ['pos-0', 'pos-1', 'pos-2', 'pos-3'];
    const queueDistance = 50; // Distance between queued cars
    
    let queuePos;
    switch(direction) {
        case 'north-to-south':
            queuePos = `calc(50% - ${160 + (position * queueDistance)}px)`;
            car.style.top = queuePos;
            break;
        case 'south-to-north':
            queuePos = `calc(50% + ${140 + (position * queueDistance)}px)`;
            car.style.top = queuePos;
            break;
        case 'west-to-east':
            queuePos = `calc(50% - ${160 + (position * queueDistance)}px)`;
            car.style.left = queuePos;
            break;
        case 'east-to-west':
            queuePos = `calc(50% + ${140 + (position * queueDistance)}px)`;
            car.style.left = queuePos;
            break;
    }
}

function refreshQueuePositions(direction) {
    const layer = carsLayer();
    if (!layer) return;
    
    const waiting = Array.from(layer.querySelectorAll(`.car.waiting.${direction}`));
    
    waiting.forEach((car, index) => {
        const idx = Math.min(index, MAX_QUEUE - 1);
        
        car.classList.forEach(cl => { 
            if (cl.startsWith('pos-')) car.classList.remove(cl); 
        });
        
        car.classList.add(`pos-${idx}`);
        setCarQueuePosition(car, direction, idx);
    });
    updateStatistics();
}

function spawnCarForCurrentState(direction) {
    spawnCar(direction);
}

function startSpawner() {
    if (spawnIntervalId) return;
    console.log('🚀 Starting spawner');
    spawnIntervalId = setInterval(() => {
        if (!running) return;
        const layer = carsLayer();
        if (!layer) return;
        const active = layer.querySelectorAll('.car').length;
        if (active >= MAX_ACTIVE_CARS) return;
        
        const perApproachProb = 0.25;
        approaches.forEach(dir => {
            if (Math.random() < perApproachProb) {
                spawnCarForCurrentState(dir);
            }
        });
    }, 3000); // Slightly longer interval to allow for approach time
}

function stopSpawner() {
    if (spawnIntervalId) { 
        clearInterval(spawnIntervalId); 
        spawnIntervalId = null; 
        console.log('🛑 Spawner stopped');
    }
}

// Initialize everything when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('🚦 Traffic Simulator: DOMContentLoaded fired');
    const toggleBtn = document.getElementById('toggle');
    const speedInput = document.getElementById('speed');
    const speedValue = document.getElementById('speedValue');

    if (!toggleBtn || !speedInput || !speedValue) {
        console.error('Required UI elements not found', { toggleBtn, speedInput, speedValue });
        const msg = document.createElement('div');
        msg.style.position = 'fixed';
        msg.style.left = '8px';
        msg.style.right = '8px';
        msg.style.top = '8px';
        msg.style.padding = '12px';
        msg.style.background = 'rgba(255,0,0,0.9)';
        msg.style.color = '#fff';
        msg.style.fontWeight = '700';
        msg.style.zIndex = 9999;
        msg.textContent = 'ERROR: Kontrol lampu tidak ditemukan di halaman. Pastikan `toggle`, `speed`, dan `speedValue` ada.';
        document.body.prepend(msg);
        return;
    }

    toggleBtn.addEventListener('click', () => {
        running = !running;
        toggleBtn.textContent = running ? 'Pause' : 'Start';
        toggleBtn.style.background = running ? '#4CAF50' : '#ff9800';
        toggleBtn.style.color = 'white';
        
        if (running) { 
            console.log('▶️ Simulation started');
            startCycle(); 
            startSpawner(); 
        } else { 
            console.log('⏸️ Simulation paused');
            clearTimeout(timer); 
            stopSpawner(); 
        }
    });

    speedInput.addEventListener('input', (e) => {
        speed = parseFloat(e.target.value) || 1;
        speedValue.textContent = speed + 'x';
        console.log(`🎚️ Speed changed to: ${speed}x`);
        if (running) startCycle();
    });

    const dbgSetNorth = document.getElementById('dbgSetNorth');
    const dbgCheck = document.getElementById('dbgCheck');
    const dbgStatus = document.getElementById('dbgStatus');
    const dbgSpawn = document.getElementById('dbgSpawn');

    if (dbgSetNorth) dbgSetNorth.addEventListener('click', () => {
        setLight('north','green');
        dbgStatus.textContent = 'North set to GREEN (debug)';
        dbgStatus.className = 'success';
    });

    if (dbgCheck) dbgCheck.addEventListener('click', () => {
        const bulbs = document.querySelectorAll('.bulb');
        const activeBulbs = document.querySelectorAll('.bulb.active');
        const cars = document.querySelectorAll('.car').length;
        const waiting = document.querySelectorAll('.car.waiting').length;
        const moving = document.querySelectorAll('.car.go').length;
        
        dbgStatus.textContent = `Bulbs: ${bulbs.length} total, ${activeBulbs.length} active | Cars: ${cars} total, ${waiting} waiting, ${moving} moving`;
        dbgStatus.className = '';
        
        console.log('🔍 Debug check:', {
            bulbs: bulbs.length,
            activeBulbs: activeBulbs.length,
            totalCars: cars,
            waitingCars: waiting,
            movingCars: moving,
            currentPhase: phases[phaseIndex].name,
            activeCarsCount: activeCars.size
        });
    });

    if (dbgSpawn) dbgSpawn.addEventListener('click', () => {
        const directions = ['north-to-south', 'south-to-north', 'west-to-east', 'east-to-west'];
        const randomDir = directions[Math.floor(Math.random() * directions.length)];
        spawnCar(randomDir);
        dbgStatus.textContent = `Spawned 1 car (${randomDir})`;
        dbgStatus.className = 'success';
    });

    try {
        speedValue.textContent = speed + 'x';
        toggleBtn.style.background = '#4CAF50';
        toggleBtn.style.color = 'white';
        applyPhase(phases[phaseIndex].name);
        startCycle();
        startSpawner();
        updateStatistics();
        console.log('✅ Traffic Simulator initialized successfully!');
    } catch (err) {
        console.error('❌ Initialization error', err);
        const errBox = document.createElement('div');
        errBox.style.position = 'fixed';
        errBox.style.left = '8px';
        errBox.style.right = '8px';
        errBox.style.bottom = '8px';
        errBox.style.padding = '10px';
        errBox.style.background = 'rgba(0,0,0,0.8)';
        errBox.style.color = '#fff';
        errBox.textContent = 'Initialisasi lampu gagal — lihat console untuk detail.';
        document.body.append(errBox);
    }
});

// Global access for debugging
window._traffic = { 
    phases, 
    setLight, 
    isDirectionGreen, 
    isDirectionYellow,
    isDirectionRed,
    spawnCar,
    releaseCarsForDirection,
    carsLayer: () => document.querySelector('.cars'),
    updateStatistics,
    debug: () => {
        console.log('=== TRAFFIC DEBUG INFO ===');
        console.log('Current phase:', phases[phaseIndex].name);
        console.log('Total cars:', document.querySelectorAll('.car').length);
        console.log('Waiting cars:', document.querySelectorAll('.car.waiting').length);
        console.log('Moving cars:', document.querySelectorAll('.car.go').length);
        console.log('Active cars (Set):', activeCars.size);
    },
    forceMove: (direction) => {
        const layer = carsLayer();
        const car = layer.querySelector(`.car.waiting.${direction}`);
        if (car) {
            console.log(`🔄 Manually moving car: ${direction}`);
            startCarMovement(car, direction);
        } else {
            console.log(`❌ No waiting car found for: ${direction}`);
        }
    },
    clearAllCars: () => {
        const layer = carsLayer();
        const cars = layer.querySelectorAll('.car');
        cars.forEach(car => {
            activeCars.delete(car.dataset.id);
            const timeoutId = carMovementTimeouts.get(car.dataset.id);
            if (timeoutId) clearTimeout(timeoutId);
            car.remove();
        });
        carMovementTimeouts.clear();
        updateStatistics();
        console.log('🧹 All cars cleared');
    }
};

console.log('🚦 Traffic Simulator loaded successfully!');