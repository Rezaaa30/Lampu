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
const OBEY_RATE = 1.0;
const BASE_TRAVEL = 4.0; // Lebih cepat
const MIN_CROSS = 1.0;

// Statistics
let totalCarsSpawned = 0;
let carsCompleted = 0;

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
        // Force release cars for this phase
        setTimeout(() => {
            releaseCarsForPhase('ns');
        }, 200);
    } else if (phaseName === 'ns-yellow') {
        setLight('north','yellow');
        setLight('south','yellow');
        setLight('east', 'red');
        setLight('west', 'red');
    } else if (phaseName === 'ew-green') {
        setLight('east','green');
        setLight('west','green');
        setLight('north', 'red');
        setLight('south', 'red');
        // Force release cars for this phase
        setTimeout(() => {
            releaseCarsForPhase('ew');
        }, 200);
    } else if (phaseName === 'ew-yellow') {
        setLight('east','yellow');
        setLight('west','yellow');
        setLight('north', 'red');
        setLight('south', 'red');
    }
    
    updateStatistics();
}

function releaseCarsForPhase(axis) {
    console.log(`🎯 FORCE releasing cars for axis: ${axis}`);
    const directions = axis === 'ns' 
        ? ['north-to-south', 'south-to-north'] 
        : ['west-to-east', 'east-to-west'];
    
    directions.forEach(dir => {
        if (isDirectionGreen(dir)) {
            allowCarsToGo([dir]);
        }
    });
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
const carsLayer = () => document.querySelector('.cars');
const laneCounters = {
    'north-to-south': 0,
    'south-to-north': 0,
    'west-to-east': 0,
    'east-to-west': 0
};

// SIMPLIFIED: Remove centerAxis and complex inFlight logic
const activeCars = new Set();
const MAX_QUEUE = 4;
const MAX_ACTIVE_CARS = 20;
const approaches = ['north-to-south','south-to-north','west-to-east','east-to-west'];
let spawnIntervalId = null;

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

    // Always try to go if green, otherwise queue
    if (isDirectionGreen(direction)) {
        console.log(`🚦 Car going immediately: ${direction}`);
        car.classList.add('go');
        setTimeout(() => {
            moveCar(car, travelDurationSeconds(), direction);
        }, 300);
    } else {
        console.log(`⏳ Car queued: ${direction}`);
        setTimeout(() => {
            enqueueCar(car);
        }, 200);
    }

    updateStatistics();

    // Safety cleanup
    setTimeout(() => { 
        if (car && car.parentNode) {
            console.log(`🧹 Safety cleanup: ${direction}`);
            activeCars.delete(car.dataset.id);
            car.remove();
            updateStatistics();
        }
    }, (travelDurationSeconds() * 1000) + 10000);
}

function handleCarsForPhase(phaseName) {
    console.log('Phase changed to:', phaseName);
    updateStatistics();
}

function allowCarsToGo(directions) {
    const layer = carsLayer();
    if (!layer) return;
    
    console.log(`🟢 Allowing cars to go: ${directions.join(', ')}`);
    
    directions.forEach(dir => {
        if (!isDirectionGreen(dir)) {
            console.log(`🔴 Not green for: ${dir}`);
            return;
        }
        
        const waiting = Array.from(layer.querySelectorAll(`.car.waiting.${dir}`));
        if (waiting.length === 0) {
            console.log(`ℹ️ No waiting cars for: ${dir}`);
            return;
        }
        
        const car = waiting[0];
        console.log(`🎯 Allowing car to go: ${dir} (ID: ${car.dataset.id})`);
        
        // Remove from queue and start moving
        car.classList.remove('waiting');
        car.classList.remove('pos-0', 'pos-1', 'pos-2', 'pos-3');
        car.classList.add('go');
        
        setTimeout(() => {
            moveCar(car, travelDurationSeconds(), dir);
            refreshQueuePositions(dir);
        }, 400);
    });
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
    
    console.log(`📥 Car enqueued at position ${idx} for direction: ${dir}`);
    refreshQueuePositions(dir);
    updateStatistics();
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
    }, 2500);
}

function stopSpawner() {
    if (spawnIntervalId) { 
        clearInterval(spawnIntervalId); 
        spawnIntervalId = null; 
        console.log('🛑 Spawner stopped');
    }
}

// SIMPLIFIED moveCar function - NO MORE CENTER AXIS ISSUES
function moveCar(car, durationSec, direction) {
    if (!car || !car.parentNode) {
        console.error('❌ Invalid car or car not in DOM:', direction);
        return;
    }
    
    console.log(`▶️ Moving car: ${direction} for ${durationSec} seconds (ID: ${car.dataset.id})`);
    
    // Track active car
    activeCars.add(car.dataset.id);
    
    // Remove any waiting classes
    car.classList.remove('waiting', 'pos-0', 'pos-1', 'pos-2', 'pos-3');
    car.classList.add('go', 'moving');
    
    // Reset transition and position
    car.style.transition = 'none';
    
    // Set initial position based on direction
    let startPos, endPos, property;
    
    switch(direction) {
        case 'north-to-south':
            startPos = '-60px';
            endPos = '700px';
            property = 'top';
            if (car.classList.contains('lane-0')) {
                car.style.left = 'calc(50% - 35px)';
            } else {
                car.style.left = 'calc(50% + 5px)';
            }
            car.style.top = startPos;
            break;
            
        case 'south-to-north':
            startPos = '700px';
            endPos = '-60px';
            property = 'top';
            if (car.classList.contains('lane-0')) {
                car.style.left = 'calc(50% - 35px)';
            } else {
                car.style.left = 'calc(50% + 5px)';
            }
            car.style.top = startPos;
            break;
            
        case 'west-to-east':
            startPos = '-60px';
            endPos = '700px';
            property = 'left';
            if (car.classList.contains('lane-0')) {
                car.style.top = 'calc(50% - 25px)';
            } else {
                car.style.top = 'calc(50% + 5px)';
            }
            car.style.left = startPos;
            break;
            
        case 'east-to-west':
            startPos = '700px';
            endPos = '-60px';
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
    
    // Apply movement transition
    car.style.transition = `${property} ${durationSec}s linear`;
    
    // Set final position
    if (property === 'top') {
        car.style.top = endPos;
    } else {
        car.style.left = endPos;
    }
    
    console.log(`🎬 Car movement started: ${direction} from ${startPos} to ${endPos}`);

    // Handle completion
    const onTransitionEnd = () => {
        console.log(`✅ Car reached destination: ${direction} (ID: ${car.dataset.id})`);
        car.removeEventListener('transitionend', onTransitionEnd);
        
        // Remove from active cars
        activeCars.delete(car.dataset.id);
        
        // Remove car from DOM
        if (car.parentNode) {
            car.remove();
            console.log(`🗑️ Car removed from DOM: ${direction}`);
            incrementCompletedCars();
        }
        
        updateStatistics();
        
        // Allow next car to go immediately
        setTimeout(() => {
            if (isDirectionGreen(direction)) {
                allowCarsToGo([direction]);
            }
        }, 100);
    };

    car.addEventListener('transitionend', onTransitionEnd);

    // Safety timeout
    setTimeout(() => {
        if (car.parentNode) {
            console.log(`⏰ Safety timeout - removing car: ${direction}`);
            car.removeEventListener('transitionend', onTransitionEnd);
            activeCars.delete(car.dataset.id);
            car.remove();
            incrementCompletedCars();
        }
        updateStatistics();
    }, (durationSec * 1000) + 2000);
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
    spawnCar,
    allowCarsToGo,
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
            car.classList.remove('waiting');
            car.classList.add('go');
            moveCar(car, travelDurationSeconds(), direction);
        } else {
            console.log(`❌ No waiting car found for: ${direction}`);
        }
    },
    clearAllCars: () => {
        const layer = carsLayer();
        const cars = layer.querySelectorAll('.car');
        cars.forEach(car => car.remove());
        activeCars.clear();
        updateStatistics();
        console.log('🧹 All cars cleared');
    }
};

console.log('🚦 Traffic Simulator loaded successfully!');