/**
 * Realistic Interactive Jellyfish Simulation
 * Features multiple entities (Iqra and Noor), advanced fluid physics, multi-layered ribbed rendering.
 */

const canvas = document.getElementById('simCanvas');
const ctx = canvas.getContext('2d');

let width, height;
let pointer = { x: 0, y: 0, vx: 0, vy: 0, px: 0, py: 0, isDown: false, clickEffect: 0 };
let particles = [];
const NUM_PARTICLES = 100;

const bgPalette = ['#010514', '#001a33'];

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    if (pointer.x === 0 && pointer.y === 0) {
        pointer.x = pointer.px = width / 2;
        pointer.y = pointer.py = height / 2;
    }
}
window.addEventListener('resize', resize);
resize();

// Input handling
function updatePointer(x, y) {
    pointer.px = pointer.x;
    pointer.py = pointer.y;
    pointer.x = x;
    pointer.y = y;
    pointer.vx = pointer.x - pointer.px;
    pointer.vy = pointer.y - pointer.py;
}
window.addEventListener('mousemove', e => updatePointer(e.clientX, e.clientY));
window.addEventListener('touchmove', e => updatePointer(e.touches[0].clientX, e.touches[0].clientY));
window.addEventListener('mousedown', () => { pointer.isDown = true; pointer.clickEffect = 1.0; jellyfishes.forEach(j => j.scare()); });
window.addEventListener('mouseup', () => pointer.isDown = false);
window.addEventListener('touchstart', () => { pointer.isDown = true; pointer.clickEffect = 1.0; jellyfishes.forEach(j => j.scare()); });
window.addEventListener('touchend', () => pointer.isDown = false);

// Physics classes
class Point {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.oldX = x;
        this.oldY = y;
        this.pinned = false;
    }

    update(friction = 0.96, gravity = -0.02) {
        if (this.pinned) return;
        
        let vx = (this.x - this.oldX) * friction;
        let vy = (this.y - this.oldY) * friction;
        
        // Apply mouse current
        const dx = this.x - pointer.x;
        const dy = this.y - pointer.y;
        const distSq = dx*dx + dy*dy;
        if (distSq < 15000) {
            const force = (15000 - distSq) / 15000;
            vx += pointer.vx * force * 0.05;
            vy += pointer.vy * force * 0.05;
        }

        this.oldX = this.x;
        this.oldY = this.y;
        this.x += vx;
        this.y += vy + gravity;
    }
}

class Constraint {
    constructor(p1, p2, length, stiffness = 0.9) {
        this.p1 = p1;
        this.p2 = p2;
        this.length = length;
        this.stiffness = stiffness;
    }

    resolve() {
        const dx = this.p2.x - this.p1.x;
        const dy = this.p2.y - this.p1.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist === 0) return;
        const diff = (this.length - dist) / dist;
        const offsetX = dx * diff * 0.5 * this.stiffness;
        const offsetY = dy * diff * 0.5 * this.stiffness;

        if (!this.p1.pinned) { this.p1.x -= offsetX; this.p1.y -= offsetY; }
        if (!this.p2.pinned) { this.p2.x += offsetX; this.p2.y += offsetY; }
    }
}

class Tentacle {
    constructor(x, y, numSegments, segmentLength, isOralArm = false) {
        this.points = [];
        this.constraints = [];
        this.isOralArm = isOralArm;
        
        for (let i = 0; i < numSegments; i++) {
            this.points.push(new Point(x, y + i * segmentLength));
            if (i > 0) this.constraints.push(new Constraint(this.points[i - 1], this.points[i], segmentLength, 0.8));
        }
    }

    update(tx, ty) {
        this.points[0].x = tx;
        this.points[0].y = ty;
        this.points[0].pinned = true;

        for (let i = 0; i < this.points.length; i++) {
            if (!this.points[i].pinned) {
                this.points[i].x += (Math.random() - 0.5) * (this.isOralArm ? 0.8 : 1.5);
                this.points[i].update(0.95, this.isOralArm ? -0.08 : -0.12); 
            }
        }
        for (let j = 0; j < 3; j++) {
            for (let i = 0; i < this.constraints.length; i++) this.constraints[i].resolve();
        }
    }

    draw(ctx, bellAlpha, palette) {
        if (this.isOralArm) {
            ctx.beginPath();
            ctx.moveTo(this.points[0].x, this.points[0].y);
            for (let i = 1; i < this.points.length; i++) {
                const p = this.points[i];
                const pPrev = this.points[i - 1];
                const midX = (p.x + pPrev.x) / 2;
                const midY = (p.y + pPrev.y) / 2;
                ctx.quadraticCurveTo(pPrev.x, pPrev.y, midX, midY);
            }
            ctx.lineTo(this.points[this.points.length - 1].x, this.points[this.points.length - 1].y);
            
            ctx.strokeStyle = palette.arms + (0.6 * bellAlpha) + ')';
            ctx.lineWidth = 10;
            ctx.lineCap = 'round';
            ctx.stroke();
            ctx.strokeStyle = palette.core + (0.8 * bellAlpha) + ')';
            ctx.lineWidth = 4;
            ctx.stroke();
        } else {
            ctx.beginPath();
            ctx.moveTo(this.points[0].x, this.points[0].y);
            for (let i = 1; i < this.points.length; i++) {
                const p = this.points[i];
                const pPrev = this.points[i - 1];
                ctx.quadraticCurveTo(pPrev.x, pPrev.y, (p.x + pPrev.x) / 2, (p.y + pPrev.y) / 2);
            }
            ctx.strokeStyle = palette.tentacle + (0.3 * bellAlpha) + ')';
            ctx.lineWidth = 1;
            ctx.stroke();
            
            // Occasionally emit a particle from the end of a tentacle
            if (Math.random() < 0.005) {
                const tail = this.points[this.points.length - 1];
                particles.push(new Particle(tail.x, tail.y, true, palette));
            }
        }
    }
}

class Jellyfish {
    constructor(x, y, name, palette) {
        this.x = x;
        this.y = y;
        this.vx = 0;
        this.vy = 0;
        this.angle = Math.random() * Math.PI * 2;
        this.phase = Math.random() * Math.PI;
        this.pulseSpeed = 0.02 + Math.random() * 0.01;
        this.size = 80;
        this.scared = false;
        
        this.name = name;
        this.palette = palette;
        
        this.oralArms = [];
        for (let i = 0; i < 5; i++) this.oralArms.push(new Tentacle(this.x, this.y, 25, 6, true));
        
        this.tentacles = [];
        for (let i = 0; i < 40; i++) this.tentacles.push(new Tentacle(this.x, this.y, 18, 10, false));
    }

    scare() {
        this.scared = true;
        this.pulseSpeed = 0.25; 
        for(let i=0; i<40; i++) particles.push(new Particle(this.x, this.y, true, this.palette));
    }

    update() {
        this.phase += this.pulseSpeed;
        
        if (this.scared) {
            this.pulseSpeed *= 0.94; 
            if (this.pulseSpeed < 0.03) {
                this.pulseSpeed = 0.03;
                this.scared = false;
            }
        }

        const pulse = Math.sin(this.phase);
        const isPulsing = Math.cos(this.phase) > 0 && pulse > 0.5;
        
        let targetAngle;
        if (this.scared) {
            targetAngle = Math.atan2(this.y - pointer.y, this.x - pointer.x);
        } else {
            // Target the pointer, but add individual wander
            targetAngle = Math.atan2(pointer.y - this.y, pointer.x - this.x);
            targetAngle += Math.sin(Date.now() * 0.0005 + this.x) * 0.5;
        }

        let angleDiff = targetAngle - this.angle;
        while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
        while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
        this.angle += angleDiff * 0.04;

        let thrust = (isPulsing ? 4.5 : 0.6);
        if (this.scared) thrust *= 3.0;

        this.vx += Math.cos(this.angle) * thrust * 0.1;
        this.vy += Math.sin(this.angle) * thrust * 0.1;
        
        // Repel from each other
        jellyfishes.forEach(other => {
            if (other === this) return;
            const dx = this.x - other.x;
            const dy = this.y - other.y;
            const dist = Math.sqrt(dx*dx + dy*dy);
            if (dist < 200 && dist > 0) {
                this.vx += (dx / dist) * 0.2;
                this.vy += (dy / dist) * 0.2;
            }
        });

        this.vx *= 0.92;
        this.vy *= 0.92;
        
        this.x += this.vx;
        this.y += this.vy;

        // Wrap edges smoothly
        if (this.x < -100) this.x = width + 100;
        if (this.x > width + 100) this.x = -100;
        if (this.y < -100) this.y = height + 100;
        if (this.y > height + 100) this.y = -100;

        const bellBottomX = this.x - Math.cos(this.angle) * (this.size * 0.4);
        const bellBottomY = this.y - Math.sin(this.angle) * (this.size * 0.4);

        this.oralArms.forEach((arm, i) => {
            const spread = (i - 2) * 12;
            const ox = bellBottomX + Math.cos(this.angle + Math.PI/2) * spread;
            const oy = bellBottomY + Math.sin(this.angle + Math.PI/2) * spread;
            arm.update(ox, oy);
        });

        this.tentacles.forEach((t, i) => {
            const angleOffset = (i / this.tentacles.length) * Math.PI - Math.PI/2;
            const radius = this.size * 1.0 + pulse * 20;
            const ox = this.x + Math.cos(this.angle + angleOffset) * radius;
            const oy = this.y + Math.sin(this.angle + angleOffset) * radius;
            t.update(ox, oy);
        });
    }

    draw(ctx) {
        const pulse = Math.sin(this.phase);
        const squish = 1 - pulse * 0.15;
        const currentSize = this.size;
        const bellWidth = currentSize * 1.2 + pulse * 25;
        const bellHeight = currentSize * squish;

        const baseAlpha = this.scared ? 1.0 : 0.6 + pulse * 0.3;

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle - Math.PI / 2);

        // Draw appendages
        ctx.restore();
        ctx.globalCompositeOperation = 'lighter';
        this.tentacles.forEach(t => t.draw(ctx, baseAlpha, this.palette));
        this.oralArms.forEach(arm => arm.draw(ctx, baseAlpha, this.palette));
        
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle - Math.PI / 2);

        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowBlur = this.scared ? 80 : 40;
        ctx.shadowColor = this.palette.glow + '1)';

        // Inner Core (Dense, super bright)
        ctx.beginPath();
        ctx.moveTo(0, -bellHeight * 0.7);
        ctx.bezierCurveTo(
            bellWidth * 0.4, -bellHeight * 0.5, 
            bellWidth * 0.5, 0, 
            bellWidth * 0.3, bellHeight * 0.4
        );
        ctx.quadraticCurveTo(0, bellHeight * 0.4 - pulse * 15, -bellWidth * 0.3, bellHeight * 0.4);
        ctx.bezierCurveTo(
            -bellWidth * 0.5, 0, 
            -bellWidth * 0.4, -bellHeight * 0.5, 
            0, -bellHeight * 0.7
        );
        ctx.fillStyle = this.palette.core + (baseAlpha * 0.9) + ')';
        ctx.fill();

        // Outer Bell (Mushroom-like, ribbed)
        ctx.beginPath();
        ctx.moveTo(0, -bellHeight);
        ctx.bezierCurveTo(
            bellWidth * 1.1, -bellHeight * 0.7, 
            bellWidth * 1.3, bellHeight * 0.2, 
            bellWidth * 0.8, bellHeight * 0.8
        );
        ctx.quadraticCurveTo(0, bellHeight * 0.8 - pulse * 30, -bellWidth * 0.8, bellHeight * 0.8);
        ctx.bezierCurveTo(
            -bellWidth * 1.3, bellHeight * 0.2, 
            -bellWidth * 1.1, -bellHeight * 0.7, 
            0, -bellHeight
        );
        
        const grad = ctx.createRadialGradient(0, -bellHeight*0.3, 0, 0, 0, bellWidth*1.3);
        grad.addColorStop(0, this.palette.bell + (baseAlpha * 0.6) + ')');
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        
        ctx.fillStyle = grad;
        ctx.fill();
        
        // Ribbed texture on bell
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = this.palette.core + (baseAlpha * 0.5) + ')';
        for (let i = -3; i <= 3; i++) {
            const spread = i * (bellWidth * 0.25);
            ctx.beginPath();
            ctx.moveTo(0, -bellHeight);
            ctx.quadraticCurveTo(spread * 1.5, -bellHeight * 0.2, spread, bellHeight * 0.75 - Math.abs(i) * 5 - pulse * 25);
            ctx.stroke();
        }

        ctx.restore();

        // Draw Name text hovering above the bell
        ctx.save();
        ctx.translate(this.x, this.y);
        
        // Make text gently bob and align upright-ish or follow rotation smoothly
        // We'll just float it slightly above the bell, independent of the jellyfish's rapid rotations
        const textYOffset = -bellHeight - 40 + Math.sin(this.phase) * 10;
        
        ctx.font = "700 24px 'Orbitron', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        
        // Glowing text
        ctx.globalCompositeOperation = 'lighter';
        ctx.shadowBlur = 20;
        ctx.shadowColor = this.palette.core + '1)';
        ctx.fillStyle = '#ffffff';
        
        // Add slight opacity pulse
        ctx.globalAlpha = 0.7 + pulse * 0.3;
        ctx.fillText(this.name.toUpperCase(), 0, textYOffset);
        
        // Inner core color for the text itself
        ctx.shadowBlur = 0;
        ctx.fillStyle = this.palette.core + '1)';
        ctx.fillText(this.name.toUpperCase(), 0, textYOffset);

        ctx.restore();
    }
}

class Particle {
    constructor(x, y, isSpark = false, palette = null) {
        this.x = x || Math.random() * width;
        this.y = y || Math.random() * height;
        this.vx = isSpark ? (Math.random() - 0.5) * 15 : (Math.random() - 0.5);
        this.vy = isSpark ? (Math.random() - 0.5) * 15 : (Math.random() - 0.5);
        this.size = isSpark ? Math.random() * 4 + 1 : Math.random() * 1.5 + 0.5;
        this.isSpark = isSpark;
        this.life = isSpark ? 1.0 : -1;
        this.palette = palette || { core: 'rgba(0, 150, 255, ' };
    }

    update() {
        if (this.isSpark) {
            this.vx *= 0.92;
            this.vy *= 0.92;
            this.life -= 0.015;
        } else {
            this.vy -= 0.005;
            if (this.vy < -0.5) this.vy = -0.5;
            
            const dx = this.x - pointer.x;
            const dy = this.y - pointer.y;
            const distSq = dx*dx + dy*dy;
            if (distSq < 20000) {
                const force = (20000 - distSq) / 20000;
                this.vx += pointer.vx * force * 0.02;
                this.vy += pointer.vy * force * 0.02;
            }
            
            if (this.y < -10) this.y = height + 10;
            if (this.x < -10) this.x = width + 10;
            if (this.x > width + 10) this.x = -10;
        }
        this.x += this.vx;
        this.y += this.vy;
    }

    draw(ctx) {
        if (this.life < 0 && this.isSpark) return;
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        
        if (this.isSpark) {
            ctx.fillStyle = this.palette.core + this.life + ')';
            ctx.shadowBlur = 15;
            ctx.shadowColor = this.palette.core + '1)';
        } else {
            const alpha = 0.05 + Math.sin(this.x * 0.05 + Date.now() * 0.001) * 0.1;
            ctx.fillStyle = 'rgba(0, 200, 255, ' + alpha + ')';
            ctx.shadowBlur = 0;
        }
        ctx.fill();
    }
}

for (let i = 0; i < NUM_PARTICLES; i++) particles.push(new Particle());

// Palettes defining the neon style
const iqraPalette = {
    core: 'rgba(255, 0, 150, ',      // Neon Pink
    bell: 'rgba(200, 0, 255, ',      // Deep Purple
    glow: 'rgba(255, 50, 200, ',     // Hot Pink glow
    arms: 'rgba(255, 100, 200, ',    // Light Pink
    tentacle: 'rgba(255, 0, 255, '   // Magenta
};

const noorPalette = {
    core: 'rgba(0, 255, 255, ',      // Electric Cyan
    bell: 'rgba(0, 100, 255, ',      // Deep Blue
    glow: 'rgba(0, 200, 255, ',      // Cyan glow
    arms: 'rgba(100, 255, 255, ',    // Light Cyan
    tentacle: 'rgba(50, 200, 255, '  // Bright Blue
};

// Instantiate the two named jellyfish
const jellyfishes = [
    new Jellyfish(width * 0.3, height * 0.5, "Iqra", iqraPalette),
    new Jellyfish(width * 0.7, height * 0.5, "Noor", noorPalette)
];

function drawBackground() {
    const bgGrad = ctx.createRadialGradient(width/2, height*0.3, 0, width/2, height*0.3, height);
    bgGrad.addColorStop(0, bgPalette[0]);
    bgGrad.addColorStop(1, bgPalette[1]);
    ctx.fillStyle = bgGrad;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillRect(0, 0, width, height);
}

function animate() {
    drawBackground();
    
    pointer.vx = 0; 
    pointer.vy = 0;

    for (let i = particles.length - 1; i >= 0; i--) {
        particles[i].update();
        particles[i].draw(ctx);
        if (particles[i].isSpark && particles[i].life <= 0) particles.splice(i, 1);
    }

    if (pointer.clickEffect > 0) {
        ctx.globalCompositeOperation = 'lighter';
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, (1 - pointer.clickEffect) * 200, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 255, 255, ' + (pointer.clickEffect * 0.1) + ')';
        ctx.fill();
        pointer.clickEffect -= 0.05;
    }
    
    jellyfishes.forEach(j => {
        j.update();
        j.draw(ctx);
    });
    
    requestAnimationFrame(animate);
}

animate();
