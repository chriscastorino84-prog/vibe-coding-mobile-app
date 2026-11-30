# Exercise catalog review

Generated 2026-11-30T15:11:22.535Z · vocabulary 80ecd3dd47ebad60 · vector manifest 5521c314f6b6d765 · embeddings local-hashing/fh-uni-bi-v1-256 (256d)

- Exercises: 997 (876 catalog + 61 WOD-only movements + 60 Fitness Applied authored; 116 WOD movements merged into catalog records)
- Easier/harder links: 867 of 871 strength and conditioning exercises linked (derived, see progression-review.md); 0 unlinked
- Not exercises (handled as block structure): cindy-round, skills-practice, rest
- Confidence: 895 high · 101 medium · 1 low
- Records with review flags: 307
- No movement pattern (isolation/trunk/stretch only): 269

## WOD movements linked to an exercise with different equipment (30)

`split`: the equipment conflicts (e.g. barbell vs kettlebell), so the WOD movement became its own exercise. `merged`: a minor difference; the movement's aliases were added to the catalog exercise. Either way the link in `scripts/wod-compiler/movements.json` should be checked.

| Movement | Linked exercise | Movement equipment | Exercise equipment | Action |
|---|---|---|---|---|
| goblet-squat | goblet-squat | kettlebell, dumbbell | kettlebell | merged |
| pistol | kettlebell-pistol-squat | none | kettlebell | split |
| thruster | kettlebell-thruster | barbell | kettlebell | split |
| dumbbell-thruster | kettlebell-thruster | dumbbell | kettlebell | split |
| dumbbell-deadlift | barbell-deadlift | dumbbell | barbell | split |
| sumo-deadlift-high-pull | kettlebell-sumo-high-pull | barbell, kettlebell | kettlebell | merged |
| dumbbell-clean-and-jerk | one-arm-kettlebell-clean-and-jerk | dumbbell | kettlebell | split |
| dumbbell-snatch | one-arm-kettlebell-snatch | dumbbell | kettlebell | split |
| turkish-get-up | kettlebell-turkish-get-up-lunge-style | kettlebell, dumbbell | kettlebell | merged |
| ring-row | bodyweight-mid-row | rings | none | split |
| ring-push-up | pushups | rings | none | split |
| muscle-up | kipping-muscle-up | rings, pull_up_bar | pull_up_bar | split |
| strict-muscle-up | muscle-up | rings, pull_up_bar | pull_up_bar | split |
| back-extension | hyperextensions-back-extensions | ghd | none | merged |
| hip-extension | hyperextensions-back-extensions | ghd | none | merged |
| hip-and-back-extension | hyperextensions-back-extensions | ghd | none | merged |
| box-step-up | dumbbell-step-ups | box | dumbbell, box | split |
| bike | air-bike | bike | none | split |
| farmers-carry | farmers-walk | dumbbell, kettlebell, farmers_handles | farmers_handles | split |
| dumbbell-overhead-squat | one-arm-overhead-kettlebell-squats | dumbbell | kettlebell | split |
| renegade-row | alternating-renegade-row | dumbbell | kettlebell | split |
| bike-sprint | air-bike | bike | none | split |
| dumbbell-swing | one-arm-kettlebell-swings | dumbbell | kettlebell | split |
| goblet-carry | farmers-walk | kettlebell, dumbbell | farmers_handles | split |
| weighted-plank | plank | weight_plate | none | merged |
| face-pull | face-pull | none | cable | merged |
| yoke-carry | rickshaw-carry | yoke | none | merged |
| wall-ball-sit-up | sit-up | medicine_ball | none | merged |
| weighted-sit-up | sit-up | kettlebell, dumbbell, weight_plate | none | split |
| bike-distance | air-bike | bike | none | split |

## Lowest-confidence records (check these first)

| Exercise | Confidence | Flags |
|---|---|---|
| Crucifix (`crucifix`) | 0.67 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name; jointActions: no joint action derived |
| Backward Drag (`backward-drag`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Circus Bell (`circus-bell`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Conan's Wheel (`conans-wheel`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Drop Push (`drop-push`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Heavy Bag Thrust (`heavy-bag-thrust`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Keg Load (`keg-load`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Kettlebell Halo (`kettlebell-halo`) | 0.72 | patterns: pattern inferred from muscles and force, not from the name; jointActions: no joint action derived |
| Man-maker (`man-maker`) | 0.72 | instructions: lexicon movement: one-line cue only, needs full instructions; patterns: pattern inferred from muscles and force, not from the name; jointActions: no joint action derived |
| Plate ground-to-overhead (`plate-overhead`) | 0.72 | instructions: lexicon movement: one-line cue only, needs full instructions; patterns: pattern inferred from muscles and force, not from the name; jointActions: no joint action derived |
| Platform Hamstring Slides (`platform-hamstring-slides`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Quick Leap (`quick-leap`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Single Dumbbell Raise (`single-dumbbell-raise`) | 0.72 | patterns: pattern inferred from muscles and force, not from the name; jointActions: no joint action derived |
| Single Leg Push-off (`single-leg-push-off`) | 0.72 | equipment: source equipment is "other"; name did not identify it; patterns: pattern inferred from muscles and force, not from the name |
| Kneeling Arm Drill (`kneeling-arm-drill`) | 0.74 | patterns: pattern inferred from muscles and force, not from the name; mechanic: source has no compound/isolation flag |
| Alternating Deltoid Raise (`alternating-deltoid-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Around The Worlds (`around-the-worlds`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Atlas Stone Trainer (`atlas-stone-trainer`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Atlas Stones (`atlas-stones`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Backward Medicine Ball Throw (`backward-medicine-ball-throw`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Barbell Incline Shoulder Raise (`barbell-incline-shoulder-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Battling Ropes (`battling-ropes`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Bent Over Low-Pulley Side Lateral (`bent-over-low-pulley-side-lateral`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Butterfly (`butterfly`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Cable Hip Adduction (`cable-hip-adduction`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Cable Incline Pushdown (`cable-incline-pushdown`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Cable Iron Cross (`cable-iron-cross`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Cable Seated Lateral Raise (`cable-seated-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Car Drivers (`car-drivers`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Catch and Overhead Throw (`catch-and-overhead-throw`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Chest Push from 3 point stance (`chest-push-from-3-point-stance`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Chest Push (multiple response) (`chest-push-multiple-response`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Chest Push (single response) (`chest-push-single-response`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Cross Over - With Bands (`cross-over-with-bands`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Double Leg Butt Kick (`double-leg-butt-kick`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Downward Facing Balance (`downward-facing-balance`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Dumbbell Incline Shoulder Raise (`dumbbell-incline-shoulder-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Dumbbell Lying One-Arm Rear Lateral Raise (`dumbbell-lying-one-arm-rear-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Dumbbell Lying Rear Lateral Raise (`dumbbell-lying-rear-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Dumbbell Raise (`dumbbell-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Dumbbell Scaption (`dumbbell-scaption`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Flutter Kicks (`flutter-kicks`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Front Cable Raise (`front-cable-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Front Dumbbell Raise (`front-dumbbell-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Front Incline Dumbbell Raise (`front-incline-dumbbell-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Front Plate Raise (`front-plate-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Front Two-Dumbbell Raise (`front-two-dumbbell-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Glute Kickback (`glute-kickback`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Hip Extension with Bands (`hip-extension-with-bands`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Hip Flexion with Band (`hip-flexion-with-band`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Hip Lift with Band (`hip-lift-with-band`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Incline Bench Pull (`incline-bench-pull`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Incline Dumbbell Bench With Palms Facing In (`incline-dumbbell-bench-with-palms-facing-in`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Iron Cross (`iron-cross`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Isometric Chest Squeezes (`isometric-chest-squeezes`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Isometric Wipers (`isometric-wipers`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Kettlebell Pirate Ships (`kettlebell-pirate-ships`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Kettlebell Sumo High Pull (`kettlebell-sumo-high-pull`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Landmine Linear Jammer (`landmine-linear-jammer`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Lateral Raise - With Bands (`lateral-raise-with-bands`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Leg Lift (`leg-lift`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Linear 3-Part Start Technique (`linear-3-part-start-technique`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Linear Acceleration Wall Drill (`linear-acceleration-wall-drill`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Log Lift (`log-lift`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Lying One-Arm Lateral Raise (`lying-one-arm-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Medicine Ball Chest Pass (`medicine-ball-chest-pass`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Medicine Ball Scoop Throw (`medicine-ball-scoop-throw`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Mountain Climbers (`mountain-climbers`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Moving Claw Series (`moving-claw-series`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| One-Arm Incline Lateral Raise (`one-arm-incline-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| One-Arm Side Laterals (`one-arm-side-laterals`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| One-Legged Cable Kickback (`one-legged-cable-kickback`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Overhead Slam (`overhead-slam`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Power Partials (`power-partials`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Prone Manual Hamstring (`prone-manual-hamstring`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Rack Delivery (`rack-delivery`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Return Push from Stance (`return-push-from-stance`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Sandbag Load (`sandbag-load`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Seated Side Lateral Raise (`seated-side-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
| Side Lateral Raise (`side-lateral-raise`) | 0.77 | patterns: pattern inferred from muscles and force, not from the name |
