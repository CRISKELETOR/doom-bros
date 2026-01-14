const config = {
    type: Phaser.AUTO,
    width: 800,
    height: 600,
    backgroundColor: '#2d0000', // Deep hell red
    parent: 'game-container',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 600 },
            debug: false
        }
    },
    scene: {
        preload: preload,
        create: create,
        update: update
    },
    pixelArt: true // Enable pixel art rendering
};

const game = new Phaser.Game(config);

let background;

let player;
let cursors;
let bullets;
let monster;
let shields;
let flag;
let score = 0;
let scoreText;
let gameOver = false;
let monsterHealth = 3;
let canShoot = true;

let playerName = '';
let gameStarted = false;
let startTimeMs = null;
const RESULTS_STORAGE_KEY = 'doom_bros_results';

function preload() {
    this.load.image('doom_slayer_movimiento1', 'imagenes/Doom_slayer_movimiento1.png');
    this.load.image('doom_slayer_movimiento2', 'imagenes/Doom_slayer_movimiento2.png');
    this.load.image('doom_slayer_saltando', 'imagenes/Doom_slayer_saltando.png');
    this.load.image('doom_slayer_statico', 'imagenes/Doom_slayer_statico.png');

    this.load.image('fondo_infierno', 'imagenes/Fondo_infierno.png');

    this.load.image('plataforma', 'imagenes/plataforma.png');
    this.load.image('suelo', 'imagenes/Suelo.png');

    this.load.image('mounstruo_sprint1', 'imagenes/mounstruo_sprint1.png');
    this.load.image('bala', 'imagenes/bala.png');
    this.load.image('portal', 'imagenes/portal.png');
    this.load.image('escudo', 'imagenes/escudo.png');
}

function create() {
    background = this.add.image(400, 300, 'fondo_infierno');
    background.setDisplaySize(800, 600);
    background.setDepth(-1);

    const platforms = this.physics.add.staticGroup();

    const ground = platforms.create(400, 584, 'suelo');
    ground.setDisplaySize(800, 32);
    ground.refreshBody();

    // Platforms to climb
    const platform1 = platforms.create(400, 450, 'plataforma'); // First step
    platform1.setDisplaySize(160, 32);
    platform1.refreshBody();

    const platform2 = platforms.create(100, 350, 'plataforma'); // Second step
    platform2.setDisplaySize(128, 32);
    platform2.refreshBody();

    const platform3 = platforms.create(600, 250, 'plataforma'); // Third step
    platform3.setDisplaySize(160, 32);
    platform3.refreshBody();

    const platform4 = platforms.create(300, 200, 'plataforma'); // Final step (Goal area)
    platform4.setDisplaySize(96, 32);
    platform4.refreshBody();

    // --- Player ---
    player = this.physics.add.sprite(50, 500, 'doom_slayer_statico');
    player.setBounce(0.1);
    player.setCollideWorldBounds(true);
    player.setDisplaySize(32, 48);
    player.body.setSize(32, 48, true);

    this.anims.create({
        key: 'player_idle',
        frames: [{ key: 'doom_slayer_statico' }],
        frameRate: 1,
        repeat: -1
    });

    this.anims.create({
        key: 'player_walk',
        frames: [
            { key: 'doom_slayer_movimiento1' },
            { key: 'doom_slayer_movimiento2' }
        ],
        frameRate: 1,
        repeat: -1
    });

    this.anims.create({
        key: 'player_jump',
        frames: [{ key: 'doom_slayer_saltando' }],
        frameRate: 1,
        repeat: -1
    });

    player.play('player_idle');

    monster = this.physics.add.sprite(500, 500, 'mounstruo_sprint1');
    monster.setDisplaySize(40, 40);
    monster.setCollideWorldBounds(true);
    monster.setBounce(0.2);
    monster.setDrag(50);

    this.tweens.add({
        targets: monster,
        y: monster.y - 10,
        duration: 1500,
        yoyo: true,
        repeat: -1
    });
    
    flag = this.physics.add.staticSprite(300, 110, 'portal');
    flag.setDisplaySize(64, 96);
    flag.refreshBody();

    // --- Shields (Collectibles) ---
    shields = this.physics.add.group({
        key: 'escudo',
        repeat: 2,
        setXY: { x: 100, y: 0, stepX: 250 }
    });
    
    // Position shields better manually to encourage exploration
    const shieldChildren = shields.getChildren();
    shieldChildren[0].setPosition(120, 300); // On 2nd platform
    shieldChildren[1].setPosition(700, 200); // On 3rd platform
    shieldChildren[2].setPosition(50, 400);  // Near start but high

    shields.children.iterate(function (child) {
        child.setBounceY(Phaser.Math.FloatBetween(0.4, 0.8));
        child.setDisplaySize(24, 24);
        child.body.setSize(24, 24, true);
    });

    this.physics.pause();

    const nameScreen = document.getElementById('name-screen');
    const summaryScreen = document.getElementById('summary-screen');
    const nameInput = document.getElementById('player-name-input');
    const playButton = document.getElementById('play-button');
    const retryButton = document.getElementById('retry-button');

    playButton.onclick = () => {
        const value = nameInput.value.trim();
        playerName = value || 'Jugador';
        nameScreen.style.display = 'none';
        gameStarted = true;
        startTimeMs = Date.now();
        this.physics.resume();
    };

    retryButton.onclick = () => {
        summaryScreen.style.display = 'none';
        window.location.reload();
    };

    renderResultsTable();

    // --- Bullets Group ---
    bullets = this.physics.add.group({
        defaultKey: 'bala',
        maxSize: 10
    });

    // --- Colliders ---
    this.physics.add.collider(player, platforms);
    this.physics.add.collider(monster, platforms);
    this.physics.add.collider(shields, platforms);

    // Overlaps and Collisions
    this.physics.add.collider(bullets, platforms, (bullet) => {
        bullet.disableBody(true, true); // Destroy bullet on wall hit
    });

    this.physics.add.overlap(bullets, monster, hitMonster, null, this);
    this.physics.add.overlap(player, shields, collectShield, null, this);
    this.physics.add.overlap(player, flag, reachGoal, null, this);
    this.physics.add.collider(player, monster, hitPlayer, null, this);

    // --- Input ---
    cursors = this.input.keyboard.createCursorKeys();
    this.input.keyboard.on('keydown-SPACE', shoot, this);

    // --- UI ---
    scoreText = this.add.text(16, 16, 'Score: 0', { fontSize: '32px', fill: '#fff', fontFamily: 'Courier' });
    
    // Help Text
    this.add.text(16, 50, 'Controls: Arrows to Move/Jump, SPACE to Shoot', { fontSize: '16px', fill: '#aaa' });
}

function update() {
    if (gameOver || !gameStarted) {
        return;
    }

    if (cursors.left.isDown) {
        player.setVelocityX(-160);
        player.flipX = true;
        if (player.body.touching.down) {
            if (!player.anims.currentAnim || player.anims.currentAnim.key !== 'player_walk') {
                player.play('player_walk', true);
            }
        }
    } else if (cursors.right.isDown) {
        player.setVelocityX(160);
        player.flipX = false;
        if (player.body.touching.down) {
            if (!player.anims.currentAnim || player.anims.currentAnim.key !== 'player_walk') {
                player.play('player_walk', true);
            }
        }
    } else {
        player.setVelocityX(0);
        if (player.body.touching.down) {
            if (!player.anims.currentAnim || player.anims.currentAnim.key !== 'player_idle') {
                player.play('player_idle', true);
            }
        }
    }

    if (cursors.up.isDown && player.body.touching.down) {
        player.setVelocityY(-450);
        if (!player.anims.currentAnim || player.anims.currentAnim.key !== 'player_jump') {
            player.play('player_jump', true);
        }
    } else if (!player.body.touching.down && player.body.velocity.y !== 0) {
        if (!player.anims.currentAnim || player.anims.currentAnim.key !== 'player_jump') {
            player.play('player_jump', true);
        }
    }

    // Monster AI (Simple Patrol)
    if (monster.active) {
        if (monster.body.touching.right || monster.x > 750) {
            monster.setVelocityX(-100);
        } else if (monster.body.touching.left || monster.x < 400) {
            monster.setVelocityX(100);
        } else if (monster.body.velocity.x === 0) {
            monster.setVelocityX(100); // Start moving if stuck
        }
    }
}

function shoot() {
    if (gameOver) return;

    const bullet = bullets.get(player.x, player.y);

    if (bullet) {
        bullet.enableBody(true, player.x, player.y, true, true);
        bullet.setDisplaySize(8, 8);
        bullet.body.setSize(8, 8, true);
        
        // Shoot in direction player is facing (or default right)
        const velocity = player.flipX ? -400 : 400;
        bullet.setVelocity(velocity, 0);
        bullet.body.allowGravity = false; // Bullets fly straight
        
        // Destroy bullet after 2 seconds if it hits nothing
        this.time.delayedCall(2000, () => {
            if (bullet.active) bullet.disableBody(true, true);
        });
    }
}

function hitMonster(bullet, monster) {
    bullet.disableBody(true, true);
    
    monsterHealth--;
    
    // Flash monster
    monster.setTint(0xff0000);
    this.time.delayedCall(100, () => {
        if (monster.active) monster.clearTint();
    });

    if (monsterHealth <= 0) {
        monster.disableBody(true, true);
        score += 50; // Bonus for killing monster
        scoreText.setText('Score: ' + score);
    }
}

function collectShield(player, shield) {
    shield.disableBody(true, true);

    score += 10;
    scoreText.setText('Score: ' + score);
}

function hitPlayer(player, monster) {
    this.physics.pause();
    player.setTint(0xff0000);
    player.anims.play('turn');
    gameOver = true;
    
    const summaryScreen = document.getElementById('summary-screen');
    const summaryName = document.getElementById('summary-name');
    const summaryScore = document.getElementById('summary-score');
    const summaryTime = document.getElementById('summary-time');

    summaryName.textContent = playerName || 'Jugador';
    summaryScore.textContent = score.toString();
    summaryTime.textContent = startTimeMs ? formatTime(Date.now() - startTimeMs) : '0s';

    const result = {
        name: summaryName.textContent,
        score: score,
        timeMs: startTimeMs ? Date.now() - startTimeMs : 0,
        finished: false,
        ts: Date.now()
    };
    saveResult(result);
    renderResultsTable();

    summaryScreen.style.display = 'block';
}

function reachGoal(player, flag) {
    this.physics.pause();
    gameOver = true;
    
    const summaryScreen = document.getElementById('summary-screen');
    const summaryName = document.getElementById('summary-name');
    const summaryScore = document.getElementById('summary-score');
    const summaryTime = document.getElementById('summary-time');

    const elapsed = startTimeMs ? Date.now() - startTimeMs : 0;

    summaryName.textContent = playerName || 'Jugador';
    summaryScore.textContent = score.toString();
    summaryTime.textContent = formatTime(elapsed);

    const result = {
        name: summaryName.textContent,
        score: score,
        timeMs: elapsed,
        finished: true,
        ts: Date.now()
    };
    saveResult(result);
    renderResultsTable();

    summaryScreen.style.display = 'block';
}

function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    const parts = [];
    if (hours > 0) {
        parts.push(hours + 'h');
    }
    if (minutes > 0 || hours > 0) {
        parts.push(minutes + 'm');
    }
    parts.push(seconds + 's');
    return parts.join(' ');
}

function loadResults() {
    try {
        const raw = window.localStorage.getItem(RESULTS_STORAGE_KEY);
        if (!raw) return [];
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
            return parsed;
        }
        return [];
    } catch (e) {
        return [];
    }
}

function saveResult(result) {
    const list = loadResults();
    list.push(result);
    try {
        window.localStorage.setItem(RESULTS_STORAGE_KEY, JSON.stringify(list));
    } catch (e) {
    }
}

function renderResultsTable() {
    const tbody = document.querySelector('#results-table tbody');
    if (!tbody) return;
    const results = loadResults().slice().sort((a, b) => {
        return b.score - a.score || a.timeMs - b.timeMs;
    });
    tbody.innerHTML = '';
    results.forEach((r) => {
        const tr = document.createElement('tr');
        const nameTd = document.createElement('td');
        const scoreTd = document.createElement('td');
        const timeTd = document.createElement('td');
        nameTd.textContent = r.name;
        scoreTd.textContent = String(r.score);
        timeTd.textContent = formatTime(r.timeMs || 0);
        tr.appendChild(nameTd);
        tr.appendChild(scoreTd);
        tr.appendChild(timeTd);
        tbody.appendChild(tr);
    });
}
