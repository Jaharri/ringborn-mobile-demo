// Minimal Phaser 3 mobile-enabled prototype inspired by action-RPG mechanics.
// Uses placeholder shapes (no copyrighted assets).
// Player can move, attack, dodge, and fight a simple enemy. Mobile touch controls included.

const config = {
  type: Phaser.AUTO,
  parent: 'game-container',
  width: window.innerWidth,
  height: Math.max(window.innerHeight - 80, 400),
  backgroundColor: '#081018',
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: 0 }, debug: false }
  },
  scene: {
    preload,
    create,
    update
  }
};

const game = new Phaser.Game(config);

function preload() {
  // no external assets — we'll draw with graphics
}

let player, enemy, cursors;
let hpText, staminaBar;
let canAttack = true;
let canDodge = true;
let dodgeCooldown = 1000;
let attackCooldown = 450;
let lastAttack = 0;
let lastDodge = 0;

function create() {
  const scene = this;

  // Ground / arena
  const arena = scene.add.rectangle(config.width/2, config.height/2, config.width-24, config.height-24, 0x122026);
  scene.physics.add.existing(arena, false);

  // Player (circle)
  player = scene.add.circle(120, config.height/2, 22, 0xc2af7b);
  scene.physics.add.existing(player);
  player.body.setCollideWorldBounds(true);
  player.maxHP = 100;
  player.hp = 100;
  player.stamina = 100;
  player.maxStamina = 100;
  player.speed = 160;
  player.isInvulnerable = false;

  // Enemy (square)
  enemy = scene.add.rectangle(config.width - 160, config.height/2, 44, 44, 0x8b3a3a);
  scene.physics.add.existing(enemy);
  enemy.body.setCollideWorldBounds(true);
  enemy.maxHP = 120;
  enemy.hp = 120;
  enemy.speed = 70;
  enemy.attackTimer = 0;

  // Simple overlap detection for attacks
  scene.physics.add.overlap(player, enemy, onPlayerEnemyOverlap, null, scene);

  // Camera following (keeps player centered visually)
  scene.cameras.main.startFollow(player, true, 0.08, 0.08);

  // HUD
  hpText = scene.add.text(12,12, '', { fontSize: '16px', fontWeight:'700' }).setScrollFactor(0);
  staminaBar = scene.add.rectangle(12,40,120,12, 0x00aa00).setOrigin(0,0).setScrollFactor(0);

  // Controls: keyboard for desktop/testing
  cursors = scene.input.keyboard.createCursorKeys();
  scene.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE); // attack
  scene.input.keyboard.on('keydown-SPACE', ()=> tryAttack(scene));
  scene.input.keyboard.on('keydown-D', ()=> tryDodge(scene));

  // Mobile touch buttons
  document.getElementById('left-btn').addEventListener('pointerdown', ()=> moveDir = -1);
  document.getElementById('left-btn').addEventListener('pointerup', ()=> { if (moveDir === -1) moveDir = 0; });
  document.getElementById('right-btn').addEventListener('pointerdown', ()=> moveDir = 1);
  document.getElementById('right-btn').addEventListener('pointerup', ()=> { if (moveDir === 1) moveDir = 0; });
  document.getElementById('attack-btn').addEventListener('pointerdown', ()=> tryAttack(scene));
  document.getElementById('dodge-btn').addEventListener('pointerdown', ()=> tryDodge(scene));

  // Simple virtual movement state
  window.moveDir = 0;

  // Tappable arena: touch to move player toward pointer (also works on desktop)
  scene.input.on('pointerdown', function(pointer) {
    // if pointer is in right-side area, do attack instead
    const rect = document.getElementById('hud').getBoundingClientRect();
    if (pointer.y > window.innerHeight - 160 && pointer.x > window.innerWidth/2) {
      tryAttack(scene);
      return;
    }
    scene.physics.moveTo(player, pointer.worldX, pointer.worldY, player.speed);
    // stop after a short time (for mobile-friendly single-tap)
    scene.time.delayedCall(400, ()=> player.body.setVelocity(0,0));
  });

  // Simple enemy AI: follow and attack
  scene.time.addEvent({ delay: 300, loop: true, callback: ()=> enemyChase(scene) });

  // Basic instructions (non-intrusive)
  scene.add.text(12, 60, 'Move with left/right buttons or tap. Attack ☠. Dodge ↺.', { fontSize:'12px' }).setScrollFactor(0);

  updateHUD(scene);
}

function update(time, delta) {
  const scene = this;

  // Movement via virtual pad
  if (window.moveDir !== 0) {
    player.body.setVelocityX(window.moveDir * player.speed);
  } else {
    // small damping
    player.body.setVelocityX(player.body.velocity.x * 0.92);
    if (Math.abs(player.body.velocity.x) < 6) player.body.setVelocityX(0);
  }

  // simple facing
  if (player.body.velocity.x < -2) player.facing = 'left';
  else if (player.body.velocity.x > 2) player.facing = 'right';

  // Regenerate stamina slowly
  if (player.stamina < player.maxStamina) {
    player.stamina = Math.min(player.maxStamina, player.stamina + 0.06 * delta);
  }

  // enemy attack scheduling
  if (enemy && enemy.hp > 0) {
    enemy.attackTimer += delta;
    if (enemy.attackTimer > 1700) {
      enemyAttack(scene);
      enemy.attackTimer = 0;
    }
    // simple pursuit
    scene.physics.moveToObject(enemy, player, enemy.speed);
  }

  // update HUD position
  updateHUD(scene);
}

function tryAttack(scene) {
  const now = scene.time.now;
  if (now - lastAttack < attackCooldown) return;
  if (player.stamina < 10) return;
  lastAttack = now;
  player.stamina -= 10;

  // create a short-lived swing hitbox in front of player
  const dir = (player.facing === 'left') ? -1 : 1;
  const hitX = player.x + dir * 40;
  const hitY = player.y;
  const hitRadius = 34;
  // simple distance check to enemy
  if (enemy && Phaser.Math.Distance.Between(hitX, hitY, enemy.x, enemy.y) < 48) {
    damageEnemy(28);
    // small knockback
    enemy.body.velocity.x += dir * 120;
  }

  // visual attack flash
  const s = scene.add.circle(hitX, hitY, hitRadius, 0xffe6c2, 0.25);
  scene.tweens.add({ targets: s, alpha: 0, duration: 220, onComplete: ()=> s.destroy() });
}

function tryDodge(scene) {
  const now = scene.time.now;
  if (now - lastDodge < dodgeCooldown) return;
  if (player.stamina < 25) return;
  lastDodge = now;
  player.stamina -= 25;
  player.isInvulnerable = true;

  // directional dodge impulse
  const dir = (player.facing === 'left') ? -1 : 1;
  player.body.velocity.x = dir * 420;
  scene.tweens.add({ targets: player, duration: 220, ease: 'Cubic.easeOut', onComplete: ()=> {
    player.body.velocity.x = 0;
    player.isInvulnerable = false;
  }});
}

function damageEnemy(amount) {
  enemy.hp = Math.max(0, enemy.hp - amount);
  // flash
  enemy.fillColor = 0xff8b8b;
  setTimeout(()=> enemy.fillColor = 0x8b3a3a, 140);
  if (enemy.hp <= 0) {
    enemy.destroy();
  }
}

function onPlayerEnemyOverlap(p, e) {
  // if player overlaps enemy (contact), take damage unless invuln
  if (player.isInvulnerable) return;
  const scene = this;
  // small repeated damage with cooldown
  if (!player._lastHurt || scene.time.now - player._lastHurt > 600) {
    player._lastHurt = scene.time.now;
    player.hp = Math.max(0, player.hp - 18);
    // hit flash
    player.fillColor = 0xffe6c2;
    setTimeout(()=> { try { player.fillColor = 0xc2af7b; } catch(e){} }, 160);
    if (player.hp <= 0) {
      onPlayerDeath(scene);
    }
  }
}

function enemyAttack(scene) {
  // short ranged lunge if close, otherwise nothing
  if (!enemy || enemy.hp <= 0) return;
  if (Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y) < 120) {
    // lunge
    scene.tweens.add({
      targets: enemy,
      x: player.x -  (player.x < enemy.x ? -18 : 18),
      duration: 160,
      ease: 'Quad.easeOut',
      yoyo: true
    });
    // damage if overlaps shortly after
    scene.time.delayedCall(220, ()=> {
      if (Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y) < 72) {
        if (!player.isInvulnerable) {
          player.hp = Math.max(0, player.hp - 16);
          // flash
          player.fillColor = 0xffe6c2;
          setTimeout(()=> { try { player.fillColor = 0xc2af7b; } catch(e){} }, 160);
          if (player.hp <= 0) onPlayerDeath(scene);
        }
      }
    });
  }
}

function enemyChase(scene) {
  // simple idle or chase - handled in update for smoothness
  if (!enemy || enemy.hp <= 0) return;
  const dist = Phaser.Math.Distance.Between(player.x, player.y, enemy.x, enemy.y);
  if (dist > 260) {
    // teleport a bit closer to keep fun in small demo
    const nx = Phaser.Math.Clamp(player.x + Phaser.Math.Between(-200, 200), 120, config.width - 120);
    const ny = Phaser.Math.Clamp(player.y + Phaser.Math.Between(-80, 80), 120, config.height - 120);
    scene.tweens.add({ targets: enemy, x: nx, y: ny, duration: 600 });
  }
}

function updateHUD(scene) {
  if (!hpText) return;
  hpText.setText(`HP: ${Math.round(player.hp)}/${player.maxHP}   Stamina: ${Math.round(player.stamina)}`);
  staminaBar.width = Math.max(4, Math.round((player.stamina / player.maxStamina) * 120));
}

function onPlayerDeath(scene) {
  // show 'You Died' and reset after a short delay
  const text = scene.add.text(scene.cameras.main.worldView.centerX, scene.cameras.main.worldView.centerY, 'YOU DIED', { fontSize:'48px', fontWeight:'800' }).setOrigin(0.5);
  scene.cameras.main.shake(360, 0.02);
  scene.time.delayedCall(1200, ()=> {
    // respawn player and enemy
    player.hp = player.maxHP;
    player.stamina = player.maxStamina;
    player.x = 120; player.y = config.height/2;
    if (!enemy || enemy.hp <= 0) {
      // recreate enemy
      enemy = scene.add.rectangle(config.width - 160, config.height/2, 44, 44, 0x8b3a3a);
      scene.physics.add.existing(enemy);
      enemy.maxHP = 120; enemy.hp = 120; enemy.speed = 70; enemy.attackTimer = 0;
      scene.physics.add.overlap(player, enemy, onPlayerEnemyOverlap, null, scene);
    }
    text.destroy();
  });
}

// resize handling
window.addEventListener('resize', ()=> {
  game.scale.resize(window.innerWidth, Math.max(window.innerHeight - 80, 400));
});
