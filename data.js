// Ships, Weapons, Evolutions, and Passives registry
window.NeonData = {
  SHIPS: [
    {
      id: 'vector',
      name: 'VECTOR',
      icon: '💠',
      color: '#22d3ee',
      accent: '#34d399',
      tag: 'Balanced · Precision',
      perk: 'Starts with Twin Pulse Blasters. Crisp handling and +10% fire rate.',
      startWeapon: 'pulse',
      hp: 110,
      shield: 25,
      speed: 315,
      dashCd: 2.1,
      fireMult: 1.1
    },
    {
      id: 'volt',
      name: 'VOLT',
      icon: '⚡',
      color: '#c084fc',
      accent: '#38bdf8',
      tag: 'Speedster · Chain',
      perk: 'Starts with Arc Chain Lightning. Fast glide & rapid Phase Dash.',
      startWeapon: 'lightning',
      hp: 95,
      shield: 20,
      speed: 360,
      dashCd: 1.45,
      fireMult: 1.05
    },
    {
      id: 'nova',
      name: 'NOVA',
      icon: '🌀',
      color: '#34d399',
      accent: '#fbbf24',
      tag: 'Brawler · Shielded',
      perk: 'Starts with Orbital Saw-Blades. Heavy hull + regenerating energy shield.',
      startWeapon: 'blades',
      hp: 145,
      shield: 50,
      speed: 285,
      dashCd: 2.3,
      fireMult: 1.0
    }
  ],

  WEAPONS: {
    pulse: {
      id: 'pulse',
      name: 'Pulse Blasters',
      evolvedName: 'Hyperion Rail-Volley',
      icon: '💠',
      color: '#22d3ee',
      maxLevel: 5,
      levels: [
        'Auto-fires rapid cyan bolts at the nearest threat.',
        '+1 bolt per volley & +20% bolt speed.',
        '+1 pierce through swarms & faster fire rate.',
        'Fires a 4-bolt spread with heavier impact damage.',
        'EVOLVE: Twin piercing rail-bolts that shatter on impact into neon sparks!'
      ]
    },
    lightning: {
      id: 'lightning',
      name: 'Arc Lightning',
      evolvedName: 'Storm Conduit',
      icon: '⚡',
      color: '#c084fc',
      maxLevel: 5,
      levels: [
        'Snaps jagged violet bolts that jump across 3 enemies.',
        '+2 chain jumps & increased shock damage.',
        'Faster recharge + micro-stuns shocked enemies.',
        '7-target chain with +35% crit voltage.',
        'EVOLVE: Fires dual branching tesla arcs that chain across 11 targets!'
      ]
    },
    blades: {
      id: 'blades',
      name: 'Orbital Blades',
      evolvedName: 'Solar Halo',
      icon: '🌀',
      color: '#34d399',
      maxLevel: 5,
      levels: [
        '2 glowing energy blades orbit you, slicing swarms & enemy shots.',
        '+1 orbital blade & faster spin velocity.',
        'Wider orbit radius & +30% slice damage.',
        '5 blades spinning at high speed — shreds bullets on contact.',
        'EVOLVE: Blazing 7-blade Solar Halo with superheated plasma trails!'
      ]
    },
    singularity: {
      id: 'singularity',
      name: 'Black Hole Pod',
      evolvedName: 'Event Horizon',
      icon: '🕳️',
      color: '#818cf8',
      maxLevel: 5,
      levels: [
        'Launches a gravity core that drags enemies in & implodes.',
        'Stronger pull radius & heavier collapse shockwave.',
        'Faster cooldown & warps space longer before imploding.',
        'Crushes armor & triggers massive warp-grid implosions.',
        'EVOLVE: Launches twin Event Horizon vortexes that chain-detonate!'
      ]
    },
    missiles: {
      id: 'missiles',
      name: 'Nova Missiles',
      evolvedName: 'Swarm Barrage',
      icon: '🚀',
      color: '#f472b6',
      maxLevel: 5,
      levels: [
        'Launches 2 arcing homing micro-missiles with blast radius.',
        '+1 missile per salvo & wider splash blast.',
        'Faster lock-on & +35% detonation damage.',
        '4-missile salvo targeting high-HP threats & elites.',
        'EVOLVE: Unleashes a 7-missile Swarm Barrage with cluster explosions!'
      ]
    },
    nova: {
      id: 'nova',
      name: 'Thermal Nova',
      evolvedName: 'Supernova Core',
      icon: '☀️',
      color: '#fbbf24',
      maxLevel: 5,
      levels: [
        'Pulses an expanding plasma ring that burns & knocks back swarms.',
        'Larger blast radius & higher wave damage.',
        'Faster pulse cadence & heavier knockback wave.',
        'Huge golden blast ring that clears tight surrounds.',
        'EVOLVE: Double-pulse Supernova wave that incinerates the screen!'
      ]
    }
  },

  PASSIVES: {
    capacitor: {
      id: 'capacitor',
      name: 'Quantum Capacitor',
      icon: '🔋',
      maxLevel: 5,
      desc: '+14% global fire rate & weapon cooldown speed.'
    },
    magnet: {
      id: 'magnet',
      name: 'Tractor Field',
      icon: '🧲',
      maxLevel: 5,
      desc: '+45% XP gem pickup radius & restores +12 HP on every level-up.'
    },
    thruster: {
      id: 'thruster',
      name: 'Phase Thrusters',
      icon: '💨',
      maxLevel: 5,
      desc: '+12% glide speed & -18% Phase Dash cooldown.'
    },
    hull: {
      id: 'hull',
      name: 'Hull Nanobots',
      icon: '🛡️',
      maxLevel: 5,
      desc: '+25 Max HP, +15 Shield, and faster passive hull & shield regen.'
    },
    prism: {
      id: 'prism',
      name: 'Crit Prism',
      icon: '💎',
      maxLevel: 5,
      desc: '+10% Critical Hit chance & +25% Crit Damage multiplier.'
    }
  }
};
