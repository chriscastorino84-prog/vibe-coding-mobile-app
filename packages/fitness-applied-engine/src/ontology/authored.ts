/*
  Fitness Applied authored exercises.

  Owned content written to cover movements the public-domain catalog does not
  contain (shin and ankle work, hip flexion and rotation, forearm rotation,
  wrist deviation, neck rotation, no-equipment pulling, and a few others).
  Each record is written directly in ontology terms, so nothing here is
  guessed by the classifier. Every record carries a review flag: the owner
  confirms the classification and the instructions before launch.
*/
import type { Exercise } from './exercise.js';
import { groupsOf } from './classify.js';
import type {
  ContractionEmphasis, Equipment, FatigueLevel, ImpactLevel, Intention, JointAction, Laterality, LoadType, Modality,
  MovementPattern, MovementQuality, MovementVector, Muscle, Plane, SkillLevel, TrackingInput,
} from './vocabularies.js';

export const AUTHORED_VERSION = 'authored-2026.11.30';

type Spec = {
  id: string;
  name: string;
  aliases?: string[];
  patterns?: MovementPattern[];
  vector?: MovementVector;
  qualities?: MovementQuality[];
  planes?: Plane[];
  laterality?: Laterality;
  modality?: Modality;
  primary: Muscle[];
  secondary?: Muscle[];
  joints: JointAction[];
  equipment?: Equipment[];
  anyOf?: Equipment[];
  loadType?: LoadType;
  skill?: SkillLevel;
  impact?: ImpactLevel;
  fatigue?: FatigueLevel;
  contraction?: ContractionEmphasis;
  intentions?: Intention[];
  tracking?: TrackingInput[];
  maxTestable?: boolean;
  cue: string;
  steps: string[];
};

const FREE = new Set<Equipment>(['barbell', 'dumbbell', 'kettlebell', 'weight_plate', 'safety_bar', 'sandbag']);

function build(s: Spec): Exercise {
  const equipment = s.equipment ?? ['none'];
  const modality = s.modality ?? 'strength_training';
  const stretch = modality === 'stretching' || modality === 'mobility';
  const loadType: LoadType = s.loadType ?? (stretch ? 'none'
    : equipment.some((e) => FREE.has(e)) ? 'external_free_weight'
      : equipment.some((e) => e === 'cable' || e === 'machine') ? 'external_machine'
        : equipment.some((e) => e === 'resistance_band' || e === 'mini_band') ? 'band' : 'bodyweight');
  const contraction = s.contraction ?? (stretch ? 'isometric' : 'dynamic');
  const qualities = s.qualities ?? ((s.patterns ?? []).length === 0 && !stretch ? ['isolation'] : []);
  const laterality = s.laterality ?? 'bilateral';
  const loadable = loadType === 'external_free_weight' || loadType === 'external_machine' || loadType === 'implement';
  const intentions: Intention[] = s.intentions ?? (stretch
    ? (modality === 'stretching' ? ['flexibility', 'mobility', 'cool_down', 'recovery'] : ['mobility', 'recovery', 'warm_up'])
    : qualities.includes('isolation')
      ? ['hypertrophy', 'muscular_endurance', ...(loadable ? ['max_strength' as const] : []), 'general_health']
      : ['max_strength', 'hypertrophy', 'muscular_endurance', 'general_health']);
  const tracking: TrackingInput[] = s.tracking ?? [
    ...(stretch || contraction === 'isometric' ? ['duration' as const] : [...(loadType !== 'bodyweight' && loadType !== 'none' ? ['load' as const] : []), 'reps' as const, 'rpe' as const, 'rir' as const]),
    ...(laterality === 'unilateral' ? ['side' as const] : []),
  ];
  const secondary = (s.secondary ?? []).filter((m) => !s.primary.includes(m));
  const primaryGroups = groupsOf(s.primary);
  return {
    id: s.id,
    name: s.name,
    aliases: (s.aliases ?? []).map((a) => a.toLowerCase()),
    patterns: s.patterns ?? [],
    vector: s.vector ?? 'none',
    qualities,
    planes: s.planes ?? ['sagittal'],
    laterality,
    modality,
    primaryMuscles: s.primary,
    secondaryMuscles: secondary,
    muscleGroups: { primary: primaryGroups, secondary: groupsOf(secondary).filter((g) => !primaryGroups.includes(g)) },
    jointActions: s.joints,
    equipment,
    equipmentAnyOf: s.anyOf ?? [],
    loadType,
    skill: s.skill ?? 'beginner',
    impact: s.impact ?? 'none',
    fatigue: s.fatigue ?? (stretch ? 'very_low' : 'low'),
    contraction,
    intentions,
    tracking,
    regressions: [],
    progressions: [],
    progressionSource: 'none',
    maxTestable: s.maxTestable ?? false,
    instructions: s.steps,
    cue: s.cue,
    media: { images: [], videos: [] },
    provenance: { source: 'fitness-applied-authored', recordId: s.id, revision: AUTHORED_VERSION, license: 'Fitness Applied (owned)' },
    classification: {
      confidence: 0.9,
      method: 'authored',
      methodVersion: AUTHORED_VERSION,
      review: [{ column: 'all', reason: 'new authored exercise: confirm classification and instructions' }],
    },
  };
}

const SPECS: Spec[] = [
  /* ---------- shins and ankle ---------- */
  { id: 'wall-tibialis-raise', name: 'Wall Tibialis Raise', aliases: ['tib raise', 'wall tib raise', 'toe raise'], primary: ['tibialis_anterior'], joints: ['ankle_dorsiflexion'],
    cue: 'Back on the wall, heels out front, lift the toes as high as they go.',
    steps: ['Lean your back and hips against a wall with your feet about a foot out in front, legs straight.', 'Keep your heels down and pull your toes up toward your shins as far as you can.', 'Lower slowly. Move your feet further from the wall to make it harder.'] },
  { id: 'banded-ankle-dorsiflexion', name: 'Banded Ankle Dorsiflexion', aliases: ['band tib raise', 'banded toe pull'], primary: ['tibialis_anterior'], joints: ['ankle_dorsiflexion'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Band over the top of the foot, pull the toes toward the shin.',
    steps: ['Sit with one leg straight and loop a band over the top of that foot, anchored in front of you.', 'Pull your toes back toward your shin against the band.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'seated-dumbbell-toe-raise', name: 'Seated Dumbbell Toe Raise', aliases: ['seated tib raise', 'dumbbell tibialis raise'], primary: ['tibialis_anterior'], joints: ['ankle_dorsiflexion'], equipment: ['dumbbell', 'bench'],
    cue: 'Dumbbell held between the feet, lift the toes, lower under control.',
    steps: ['Sit on the end of a bench with your lower legs hanging and a light dumbbell held between your feet.', 'Lift your toes toward your shins, raising the dumbbell.', 'Lower slowly until your toes point down.'] },
  { id: 'kettlebell-tibialis-raise', name: 'Kettlebell Tibialis Raise', aliases: ['kettlebell tib raise'], primary: ['tibialis_anterior'], joints: ['ankle_dorsiflexion'], equipment: ['kettlebell', 'bench'], laterality: 'unilateral',
    cue: 'Kettlebell handle over the toes, lift the foot, lower slowly.',
    steps: ['Sit on a bench or box high enough that your foot hangs free, and hook a light kettlebell handle over your toes.', 'Pull your toes up toward your shin.', 'Lower slowly, then switch sides after the set.'] },
  { id: 'heel-walk', name: 'Heel Walk', aliases: ['heel walks', 'walking on heels'], patterns: ['carry_gait'], qualities: ['locomotion', 'balance'], primary: ['tibialis_anterior'], secondary: ['gastrocnemius'], joints: ['ankle_dorsiflexion'],
    intentions: ['muscular_endurance', 'general_health', 'warm_up', 'balance'], tracking: ['distance', 'duration'], impact: 'low',
    cue: 'Toes up the whole time, walk on your heels.',
    steps: ['Stand tall and lift your toes and the balls of your feet off the floor.', 'Walk forward on your heels with short steps, keeping your toes up.', 'Stop when your toes start to drop.'] },
  { id: 'kneeling-shin-stretch', name: 'Kneeling Shin Stretch', aliases: ['shin stretch', 'tibialis stretch'], modality: 'stretching', primary: ['tibialis_anterior'], joints: ['ankle_plantarflexion'], equipment: ['none'],
    cue: 'Sit back on your heels with the tops of the feet flat.',
    steps: ['Kneel with the tops of your feet flat on the floor and your toes pointing straight back.', 'Sit back onto your heels until you feel a stretch along the front of your shins.', 'Hold, breathing normally. Ease off if your knees or ankles pinch.'] },
  { id: 'banded-ankle-inversion', name: 'Banded Ankle Inversion', aliases: ['band inversion'], planes: ['frontal'], primary: ['tibialis_posterior'], secondary: ['tibialis_anterior'], joints: ['ankle_inversion'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Turn the sole of the foot inward against the band.',
    steps: ['Sit with one leg out and a band around the forefoot, anchored to the outside of that foot.', 'Keeping your shin still, turn the sole of your foot inward.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'isometric-ankle-inversion', name: 'Isometric Ankle Inversion', planes: ['frontal'], primary: ['tibialis_posterior'], secondary: ['tibialis_anterior'], joints: ['ankle_inversion'], contraction: 'isometric', laterality: 'unilateral',
    cue: 'Press the inside of the foot into something that will not move, and hold.',
    steps: ['Sit with the inside edge of one foot against a table leg or your other foot.', 'Press inward as if turning the sole in, without the foot moving.', 'Hold, relax, and repeat on the other side.'] },
  { id: 'cable-ankle-inversion', name: 'Cable Ankle Inversion', planes: ['frontal'], primary: ['tibialis_posterior'], secondary: ['tibialis_anterior'], joints: ['ankle_inversion'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'Low cable on the foot, turn the sole inward, control the return.',
    steps: ['Sit side-on to a low cable with a strap around the forefoot of the leg furthest from the stack.', 'Keeping your knee still, turn the sole of your foot inward against the cable.', 'Return slowly. Use a light weight.'] },
  { id: 'banded-ankle-eversion', name: 'Banded Ankle Eversion', aliases: ['band eversion'], planes: ['frontal'], primary: ['peroneals'], joints: ['ankle_eversion'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Turn the sole of the foot outward against the band.',
    steps: ['Sit with one leg out and a band around the forefoot, anchored to the inside of that foot.', 'Keeping your shin still, turn the sole of your foot outward.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'isometric-ankle-eversion', name: 'Isometric Ankle Eversion', planes: ['frontal'], primary: ['peroneals'], joints: ['ankle_eversion'], contraction: 'isometric', laterality: 'unilateral',
    cue: 'Press the outside of the foot into a wall and hold.',
    steps: ['Sit or stand with the outside edge of one foot against a wall.', 'Press outward as if turning the sole out, without the foot moving.', 'Hold, relax, and repeat on the other side.'] },
  { id: 'cable-ankle-eversion', name: 'Cable Ankle Eversion', planes: ['frontal'], primary: ['peroneals'], joints: ['ankle_eversion'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'Low cable on the foot, turn the sole outward, control the return.',
    steps: ['Sit side-on to a low cable with a strap around the forefoot nearest the stack.', 'Keeping your knee still, turn the sole of your foot outward against the cable.', 'Return slowly. Use a light weight.'] },

  /* ---------- hip flexors ---------- */
  { id: 'standing-banded-hip-flexion', name: 'Standing Banded Hip Flexion', aliases: ['banded knee drive', 'band hip flexion'], primary: ['iliopsoas'], secondary: ['rectus_femoris', 'rectus_abdominis'], joints: ['hip_flexion'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Band on the ankle behind you, drive the knee up to hip height.',
    steps: ['Anchor a band low behind you and loop it around one ankle. Stand tall, holding something for balance if needed.', 'Drive that knee up to hip height without leaning back.', 'Lower slowly and repeat, then switch sides.'] },
  { id: 'banded-psoas-march', name: 'Banded Psoas March', aliases: ['psoas march', 'banded march'], qualities: ['anti_extension', 'stability'], primary: ['iliopsoas'], secondary: ['rectus_abdominis', 'transverse_abdominis'], joints: ['hip_flexion', 'spinal_stabilization'], equipment: ['mini_band'], laterality: 'alternating',
    intentions: ['muscular_endurance', 'stability', 'general_health', 'warm_up'],
    cue: 'Band around the feet, one knee to the chest while the other leg stays long.',
    steps: ['Lie on your back with a mini band around both feet, knees and hips bent to 90 degrees.', 'Keep your lower back flat. Straighten one leg away while the other knee stays pulled toward your chest.', 'Switch legs under control. Stop if your lower back lifts.'] },
  { id: 'seated-straight-leg-raise', name: 'Seated Straight-Leg Raise', aliases: ['seated leg lift'], primary: ['iliopsoas'], secondary: ['rectus_femoris'], joints: ['hip_flexion'], laterality: 'unilateral',
    cue: 'Sit tall, lock the knee, lift the whole leg off the floor.',
    steps: ['Sit on the floor with both legs straight and your hands beside your hips.', 'Keeping one knee locked, lift that leg a few inches off the floor.', 'Hold for a second, lower, and repeat. Lean back less to make it harder.'] },
  { id: 'cable-hip-flexion', name: 'Cable Hip Flexion', aliases: ['cable knee drive'], primary: ['iliopsoas'], secondary: ['rectus_femoris'], joints: ['hip_flexion'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'Ankle strap on a low cable behind you, knee up to hip height.',
    steps: ['Attach an ankle strap to a low cable and face away from the stack, holding the frame for balance.', 'Drive the strapped knee forward and up to hip height.', 'Lower slowly and repeat, then switch sides.'] },
  { id: 'standing-knee-drive', name: 'Standing Knee Drive', aliases: ['marching in place', 'standing march', 'high knee march'], qualities: ['balance'], primary: ['iliopsoas'], secondary: ['rectus_femoris', 'gluteus_medius'], joints: ['hip_flexion'], laterality: 'alternating',
    intentions: ['general_health', 'warm_up', 'muscular_endurance', 'balance'], impact: 'low',
    cue: 'Stand tall and lift one knee to hip height at a time.',
    steps: ['Stand tall with your feet hip-width apart.', 'Lift one knee to hip height, pause, and lower it.', 'Alternate sides at a steady pace without leaning back.'] },

  /* ---------- abductors and hip rotation ---------- */
  { id: 'side-lying-hip-abduction', name: 'Side-Lying Hip Abduction', aliases: ['side lying leg raise', 'side leg lift'], planes: ['frontal'], primary: ['gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae'], joints: ['hip_abduction'], laterality: 'unilateral',
    cue: 'Lie on your side, top leg straight, lift it toward the ceiling with the toes forward.',
    steps: ['Lie on your side with your legs stacked and your bottom knee slightly bent.', 'Keep your top leg straight and in line with your body, toes pointing forward, and lift it.', 'Lower slowly without rolling your hips back.'] },
  { id: 'clamshell', name: 'Clamshell', aliases: ['clam', 'clams', 'side lying clam'], planes: ['transverse', 'frontal'], primary: ['gluteus_medius', 'hip_external_rotators'], secondary: ['gluteus_maximus'], joints: ['hip_external_rotation', 'hip_abduction'], laterality: 'unilateral',
    cue: 'Feet together, open the top knee without rolling the hips.',
    steps: ['Lie on your side with hips and knees bent and your feet together.', 'Keep your feet touching and lift your top knee as far as you can without your hips rolling back.', 'Lower slowly. Add a mini band above the knees to make it harder.'] },
  { id: 'banded-lateral-walk', name: 'Banded Lateral Walk', aliases: ['lateral band walk', 'band side steps', 'mini band walk'], qualities: ['locomotion'], planes: ['frontal'], primary: ['gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae'], secondary: ['gluteus_maximus'], joints: ['hip_abduction'], equipment: ['mini_band'],
    intentions: ['muscular_endurance', 'hypertrophy', 'warm_up', 'general_health', 'stability'], tracking: ['reps', 'distance', 'rpe'], impact: 'low',
    cue: 'Band above the knees, sit slightly, step sideways and keep tension on the band.',
    steps: ['Place a mini band above your knees or around your ankles and sit into a slight squat.', 'Step to the side with one foot, then follow with the other without letting the feet touch.', 'Keep your toes forward and the band tight. Go both directions.'] },
  { id: 'fire-hydrant', name: 'Fire Hydrant', aliases: ['quadruped hip abduction'], planes: ['frontal', 'transverse'], primary: ['gluteus_medius', 'hip_external_rotators'], secondary: ['gluteus_maximus', 'transverse_abdominis'], joints: ['hip_abduction', 'hip_external_rotation'], laterality: 'unilateral',
    cue: 'On all fours, lift one bent knee out to the side.',
    steps: ['Start on your hands and knees with your back flat.', 'Keeping the knee bent, lift one leg out to the side until the thigh is near hip height.', 'Lower slowly without shifting your weight to the other side.'] },
  { id: 'standing-cable-hip-abduction', name: 'Standing Cable Hip Abduction', planes: ['frontal'], primary: ['gluteus_medius', 'gluteus_minimus', 'tensor_fasciae_latae'], joints: ['hip_abduction'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'Ankle strap on the far leg, sweep it out to the side.',
    steps: ['Stand side-on to a low cable with the ankle strap on the leg furthest from the stack. Hold the frame.', 'Keeping your body upright, move the strapped leg out to the side.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'seated-banded-hip-external-rotation', name: 'Seated Banded Hip External Rotation', planes: ['transverse'], primary: ['hip_external_rotators'], secondary: ['gluteus_maximus'], joints: ['hip_external_rotation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Sit tall, thigh still, swing the foot inward across the body against the band.',
    steps: ['Sit on a bench with your knees bent and a band around one ankle, anchored to the outside of that leg.', 'Keep your thigh still and move your foot inward, toward the other leg. This turns the hip outward.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'seated-banded-hip-internal-rotation', name: 'Seated Banded Hip Internal Rotation', planes: ['transverse'], primary: ['gluteus_minimus', 'tensor_fasciae_latae'], joints: ['hip_internal_rotation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Sit tall, thigh still, swing the foot outward against the band.',
    steps: ['Sit on a bench with your knees bent and a band around one ankle, anchored to the inside of that leg.', 'Keep your thigh still and move your foot outward, away from the other leg. This turns the hip inward.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'reverse-clamshell', name: 'Reverse Clamshell', aliases: ['reverse clam'], planes: ['transverse'], primary: ['gluteus_minimus', 'tensor_fasciae_latae'], joints: ['hip_internal_rotation'], laterality: 'unilateral',
    cue: 'Knees together, lift the top foot toward the ceiling.',
    steps: ['Lie on your side with hips and knees bent and your knees together.', 'Keep your knees touching and lift your top foot as high as you can.', 'Lower slowly without rolling your hips.'] },
  { id: 'ninety-ninety-hip-switch', name: '90/90 Hip Switch', aliases: ['90 90 hip switch', 'ninety ninety', 'shin box switch'], modality: 'mobility', planes: ['transverse'], primary: ['hip_external_rotators', 'gluteus_minimus'], secondary: ['gluteus_medius', 'adductor_longus'], joints: ['hip_internal_rotation', 'hip_external_rotation'], contraction: 'dynamic', tracking: ['reps', 'duration'],
    cue: 'Sit with both knees bent to one side, then rotate them over to the other side.',
    steps: ['Sit on the floor with both knees bent at 90 degrees and dropped to the same side, hands behind you for support.', 'Keeping your feet in place, lift your knees and rotate them over to the other side.', 'Move slowly side to side. Use your hands less as it gets easier.'] },

  /* ---------- adductors ---------- */
  { id: 'cossack-squat', name: 'Cossack Squat', aliases: ['side squat', 'lateral squat'], patterns: ['squat'], planes: ['frontal'], laterality: 'alternating', primary: ['adductor_magnus', 'adductor_longus', 'vastus_lateralis', 'vastus_medialis'], secondary: ['gluteus_maximus', 'gluteus_medius'], joints: ['hip_extension', 'knee_extension', 'hip_adduction', 'hip_abduction'], skill: 'intermediate', impact: 'low', fatigue: 'moderate',
    cue: 'Wide stance, sit down over one heel while the other leg stays straight.',
    steps: ['Stand with your feet much wider than your shoulders.', 'Shift your weight to one side and sit down over that heel, keeping the other leg straight with its toes turned up.', 'Push back to the middle and repeat on the other side. Go only as low as you can keep the heel down.'] },
  { id: 'copenhagen-plank', name: 'Copenhagen Plank', aliases: ['copenhagen side plank', 'adductor plank'], qualities: ['anti_lateral_flexion', 'stability'], planes: ['frontal'], laterality: 'unilateral', primary: ['adductor_longus', 'adductor_magnus'], secondary: ['obliques', 'quadratus_lumborum'], joints: ['hip_adduction', 'spinal_stabilization'], equipment: ['bench'], contraction: 'isometric', skill: 'intermediate', fatigue: 'moderate',
    intentions: ['muscular_endurance', 'stability', 'hypertrophy', 'general_health'],
    cue: 'Side plank with the top leg on a bench; hold the body in a straight line.',
    steps: ['Lie on your side with your forearm on the floor and your top leg resting on a bench, knee or ankle on the pad.', 'Lift your hips so your body is straight, pressing the top leg down into the bench. Bring the bottom leg up to meet it.', 'Hold, then switch sides. Rest the knee on the bench instead of the ankle to make it easier.'] },
  { id: 'lateral-lunge', name: 'Lateral Lunge', aliases: ['side lunge'], patterns: ['lunge'], planes: ['frontal'], laterality: 'unilateral', primary: ['adductor_magnus', 'vastus_lateralis', 'vastus_medialis', 'gluteus_maximus'], secondary: ['gluteus_medius', 'adductor_longus'], joints: ['hip_extension', 'knee_extension', 'hip_adduction', 'hip_abduction'], impact: 'low', fatigue: 'moderate',
    cue: 'Step out to the side, sit back into that hip, push back to the start.',
    steps: ['Stand tall with your feet together.', 'Take a big step to one side and sit your hips back over that foot, keeping the other leg straight.', 'Push off the bent leg to return to the start. Repeat, then switch sides.'] },
  { id: 'banded-split-squat', name: 'Banded Split Squat', aliases: ['band split squat', 'band lunge'], patterns: ['lunge'], laterality: 'unilateral', primary: ['vastus_lateralis', 'vastus_medialis', 'rectus_femoris', 'gluteus_maximus'], secondary: ['gluteus_medius', 'adductor_magnus'], joints: ['hip_extension', 'knee_extension'], equipment: ['resistance_band'], impact: 'low', fatigue: 'moderate',
    cue: 'Band under the front foot and over the shoulders; drop the back knee straight down.',
    steps: ['Stand on a band with your front foot and bring the other end over your shoulders or hold it at shoulder height. Step the other foot back.', 'Lower your back knee straight down until it is just above the floor.', 'Drive through the front foot to stand. Finish the set, then switch sides.'] },

  /* ---------- neck ---------- */
  { id: 'banded-neck-lateral-flexion', name: 'Banded Neck Lateral Flexion', planes: ['frontal'], primary: ['sternocleidomastoid'], secondary: ['trapezius_upper'], joints: ['neck_lateral_flexion'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Band around the head from the side; tip the ear toward the shoulder against it.',
    steps: ['Loop a light band around your head just above the ears, anchored at head height to one side. Sit or stand tall.', 'Tip your head away from the anchor, ear toward shoulder, without turning or shrugging.', 'Return slowly. Keep the resistance light, then switch sides.'] },
  { id: 'isometric-neck-rotation', name: 'Isometric Neck Rotation', planes: ['transverse'], primary: ['sternocleidomastoid'], secondary: ['neck_extensors'], joints: ['neck_rotation'], contraction: 'isometric', laterality: 'unilateral',
    cue: 'Hand on the side of the head; try to turn into it without moving.',
    steps: ['Sit tall and place one palm against the side of your forehead.', 'Try to turn your head toward that hand while your hand stops it from moving.', 'Hold with gentle effort, relax, and repeat on the other side.'] },
  { id: 'banded-neck-rotation', name: 'Banded Neck Rotation', planes: ['transverse'], primary: ['sternocleidomastoid'], secondary: ['neck_extensors'], joints: ['neck_rotation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Band around the head from the side; turn the chin away from the anchor.',
    steps: ['Loop a light band around your head, anchored at head height to one side.', 'Keeping your chin level, turn your head away from the anchor.', 'Return slowly. Keep the resistance light, then switch sides.'] },
  { id: 'supine-neck-rotation', name: 'Supine Neck Rotation', planes: ['transverse'], primary: ['sternocleidomastoid'], secondary: ['neck_extensors'], joints: ['neck_rotation'], laterality: 'alternating', intentions: ['muscular_endurance', 'mobility', 'general_health', 'warm_up'],
    cue: 'Lie on your back, head just off the floor, turn slowly side to side.',
    steps: ['Lie on your back with your knees bent.', 'Lift your head an inch off the floor, chin slightly tucked.', 'Turn your head slowly to one side, then the other. Rest your head down when your neck tires.'] },

  /* ---------- forearm rotation and wrist deviation ---------- */
  { id: 'banded-forearm-pronation', name: 'Banded Forearm Pronation', planes: ['transverse'], primary: ['pronator_teres'], secondary: ['wrist_flexors'], joints: ['forearm_pronation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Elbow at your side, turn the palm down against the band.',
    steps: ['Hold a band with your elbow bent at your side and your palm up, the band pulling from the outside.', 'Keeping your elbow still, turn your palm down.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'offset-dumbbell-pronation', name: 'Offset Dumbbell Pronation', aliases: ['hammer pronation'], planes: ['transverse'], primary: ['pronator_teres'], secondary: ['wrist_flexors'], joints: ['forearm_pronation'], equipment: ['dumbbell', 'bench'], laterality: 'unilateral',
    cue: 'Hold a light dumbbell by one end, forearm on the bench, rotate the palm down.',
    steps: ['Rest your forearm on a bench with your hand off the edge, holding a light dumbbell by one end so the weight points up.', 'Let the weight tip outward, then rotate your forearm to turn your palm down.', 'Control it back to the start. Switch sides after the set.'] },
  { id: 'banded-forearm-supination', name: 'Banded Forearm Supination', planes: ['transverse'], primary: ['supinator'], secondary: ['biceps_brachii'], joints: ['forearm_supination'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Elbow at your side, turn the palm up against the band.',
    steps: ['Hold a band with your elbow bent at your side and your palm down, the band pulling from the inside.', 'Keeping your elbow still, turn your palm up.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'offset-dumbbell-supination', name: 'Offset Dumbbell Supination', aliases: ['hammer supination'], planes: ['transverse'], primary: ['supinator'], secondary: ['biceps_brachii'], joints: ['forearm_supination'], equipment: ['dumbbell', 'bench'], laterality: 'unilateral',
    cue: 'Hold a light dumbbell by one end, forearm on the bench, rotate the palm up.',
    steps: ['Rest your forearm on a bench with your hand off the edge, holding a light dumbbell by one end so the weight points up.', 'Let the weight tip inward, then rotate your forearm to turn your palm up.', 'Control it back to the start. Switch sides after the set.'] },
  { id: 'dumbbell-radial-deviation', name: 'Dumbbell Radial Deviation', aliases: ['thumb side wrist raise'], planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], secondary: ['brachioradialis'], joints: ['wrist_radial_deviation'], equipment: ['dumbbell'], laterality: 'unilateral',
    cue: 'Arm at your side, dumbbell held by one end pointing forward; lift the front end with the wrist only.',
    steps: ['Stand with your arm at your side holding a light dumbbell by one end, so the weight points forward.', 'Without bending your elbow, tip your wrist to raise the front of the dumbbell (thumb side up).', 'Lower slowly. Switch sides after the set.'] },
  { id: 'banded-radial-deviation', name: 'Banded Radial Deviation', planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], secondary: ['brachioradialis'], joints: ['wrist_radial_deviation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Thumb up, forearm supported, tip the hand upward against the band.',
    steps: ['Rest your forearm on your thigh with your thumb up, holding a band anchored under your foot.', 'Tip your hand upward toward the thumb side without lifting your forearm.', 'Lower slowly and repeat, then switch sides.'] },
  { id: 'cable-radial-deviation', name: 'Cable Radial Deviation', planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], secondary: ['brachioradialis'], joints: ['wrist_radial_deviation'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'Low cable, thumb up, tip the hand upward using only the wrist.',
    steps: ['Stand beside a low cable holding the handle with your thumb up and your arm at your side.', 'Tip your hand upward toward the thumb side without bending your elbow.', 'Lower slowly. Use a light weight.'] },
  { id: 'dumbbell-ulnar-deviation', name: 'Dumbbell Ulnar Deviation', aliases: ['pinky side wrist raise'], planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], joints: ['wrist_ulnar_deviation'], equipment: ['dumbbell'], laterality: 'unilateral',
    cue: 'Arm at your side, dumbbell held by one end pointing back; lift the back end with the wrist only.',
    steps: ['Stand with your arm at your side holding a light dumbbell by one end, so the weight points behind you.', 'Without bending your elbow, tip your wrist to raise the back of the dumbbell (little-finger side up).', 'Lower slowly. Switch sides after the set.'] },
  { id: 'banded-ulnar-deviation', name: 'Banded Ulnar Deviation', planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], joints: ['wrist_ulnar_deviation'], equipment: ['resistance_band'], laterality: 'unilateral',
    cue: 'Thumb up, band from above, tip the hand downward toward the little finger.',
    steps: ['Hold a band anchored above you, thumb up and forearm supported.', 'Tip your hand downward toward the little-finger side without moving your forearm.', 'Return slowly and repeat, then switch sides.'] },
  { id: 'cable-ulnar-deviation', name: 'Cable Ulnar Deviation', planes: ['frontal'], primary: ['wrist_flexors', 'wrist_extensors'], joints: ['wrist_ulnar_deviation'], equipment: ['cable'], laterality: 'unilateral',
    cue: 'High cable, thumb up, tip the hand downward using only the wrist.',
    steps: ['Stand beside a high cable holding the handle with your thumb up and your elbow bent at your side.', 'Tip your hand downward toward the little-finger side without moving your forearm.', 'Return slowly. Use a light weight.'] },

  /* ---------- shoulder and scapula ---------- */
  { id: 'side-lying-dumbbell-internal-rotation', name: 'Side-Lying Dumbbell Internal Rotation', planes: ['transverse'], primary: ['rotator_cuff'], secondary: ['pectoralis_major_sternal', 'latissimus_dorsi'], joints: ['shoulder_internal_rotation'], equipment: ['dumbbell'], laterality: 'unilateral',
    cue: 'Lie on the working side, elbow bent at 90, lift the dumbbell toward your stomach.',
    steps: ['Lie on your side with your bottom elbow bent to 90 degrees and tucked against your ribs, a light dumbbell in that hand.', 'Rotate your forearm up toward your stomach, keeping the elbow in place.', 'Lower slowly. Switch sides after the set.'] },
  { id: 'scapular-dip', name: 'Scapular Dip', aliases: ['dip shrug', 'straight arm dip'], primary: ['pectoralis_minor', 'trapezius_lower'], secondary: ['latissimus_dorsi', 'triceps_brachii'], joints: ['scapular_depression'], equipment: ['dip_station'],
    cue: 'Arms locked on the bars, let the shoulders rise to the ears, then push them down.',
    steps: ['Support yourself on dip bars with your arms straight.', 'Keeping your elbows locked, let your body sink so your shoulders rise toward your ears.', 'Push the bars down to lift your body back up as high as you can.'] },
  { id: 'wall-slide', name: 'Wall Slide', aliases: ['wall angel', 'scapular wall slide'], modality: 'mobility', primary: ['serratus_anterior', 'trapezius_lower'], secondary: ['rotator_cuff', 'deltoid_anterior'], joints: ['scapular_upward_rotation', 'shoulder_flexion'], contraction: 'dynamic', tracking: ['reps'],
    cue: 'Forearms on the wall, slide them up overhead without shrugging.',
    steps: ['Stand facing a wall with your forearms on it, elbows at shoulder height.', 'Slide your forearms up the wall until your arms are nearly straight, keeping light pressure into the wall.', 'Slide back down slowly. Keep your ribs down and your shoulders away from your ears.'] },
  { id: 'push-up-plus', name: 'Push-Up Plus', aliases: ['scapular push-up', 'serratus push-up'], primary: ['serratus_anterior'], secondary: ['pectoralis_minor', 'pectoralis_major_sternal'], joints: ['scapular_protraction'],
    cue: 'Arms straight in a push-up position; push the floor away to round the upper back.',
    steps: ['Start at the top of a push-up with your arms straight and body in a line.', 'Without bending your elbows, let your chest sink between your shoulders.', 'Push the floor away to spread your shoulder blades. Do it from your knees to make it easier.'] },

  /* ---------- no-equipment pulling, arms and forearms ---------- */
  { id: 'prone-lat-pulldown', name: 'Prone Lat Pulldown', aliases: ['floor lat pulldown', 'prone w pulldown', 'swimmer pulldown'], patterns: ['pull'], vector: 'vertical', primary: ['latissimus_dorsi', 'trapezius_lower'], secondary: ['rhomboids', 'deltoid_posterior', 'erector_spinae'], joints: ['shoulder_adduction', 'scapular_depression', 'scapular_downward_rotation', 'elbow_flexion'],
    intentions: ['muscular_endurance', 'general_health', 'hypertrophy', 'warm_up'],
    cue: 'Face down, arms overhead off the floor, pull the elbows to your ribs.',
    steps: ['Lie face down with your arms stretched overhead and lifted an inch off the floor.', 'Pull your elbows down to your sides, squeezing your shoulder blades down and back.', 'Reach back overhead without letting your arms rest on the floor.'] },
  { id: 'doorway-row', name: 'Doorway Row', aliases: ['door frame row', 'doorframe row'], patterns: ['pull'], vector: 'horizontal', primary: ['latissimus_dorsi', 'rhomboids'], secondary: ['biceps_brachii', 'trapezius_middle', 'deltoid_posterior'], joints: ['shoulder_extension', 'scapular_retraction', 'elbow_flexion', 'grip'], impact: 'low',
    cue: 'Hold a solid door frame, lean back with straight arms, pull your chest to your hands.',
    steps: ['Stand in a doorway and grip both sides of a solid frame at chest height. Place your feet close to the frame.', 'Lean back until your arms are straight, body in a line.', 'Pull your chest toward your hands, then lower slowly. Use one arm to make it harder. Only use a frame that is firmly fixed.'] },
  { id: 'self-resisted-biceps-curl', name: 'Self-Resisted Biceps Curl', aliases: ['manual resistance curl'], primary: ['biceps_brachii', 'brachialis'], joints: ['elbow_flexion'], laterality: 'unilateral',
    cue: 'Curl one arm while the other hand pushes down on the wrist.',
    steps: ['Stand or sit with one elbow at your side, palm up. Place your other hand on that wrist.', 'Curl the arm up while the top hand pushes down enough to make it hard.', 'Keep pushing as you lower. Switch sides after the set.'] },
  { id: 'fingertip-plank', name: 'Fingertip Plank', qualities: ['anti_extension', 'grip'], primary: ['wrist_flexors'], secondary: ['rectus_abdominis', 'transverse_abdominis', 'deltoid_anterior'], joints: ['grip', 'spinal_stabilization'], contraction: 'isometric', skill: 'intermediate',
    intentions: ['muscular_endurance', 'stability', 'general_health'],
    cue: 'Push-up position on spread fingertips; keep the fingers arched.',
    steps: ['Set up at the top of a push-up with your weight on your spread fingertips instead of your palms.', 'Keep your fingers arched, not collapsed flat, and your body in a straight line.', 'Hold. Do it from your knees to make it easier.'] },
  { id: 'hand-open-close', name: 'Hand Open and Close', aliases: ['fist open close', 'finger extensions'], primary: ['wrist_flexors', 'wrist_extensors'], joints: ['grip', 'wrist_extension', 'wrist_flexion'],
    intentions: ['muscular_endurance', 'general_health', 'warm_up'], tracking: ['reps', 'duration'],
    cue: 'Arms out, squeeze a hard fist, then spread the fingers as wide as they go.',
    steps: ['Hold your arms straight out in front of you at shoulder height.', 'Squeeze both hands into tight fists, then open them and spread your fingers as wide as you can.', 'Repeat quickly without lowering your arms.'] },

  /* ---------- trunk and carries ---------- */
  { id: 'band-pallof-press', name: 'Band Pallof Press', aliases: ['banded pallof press', 'anti-rotation press'], patterns: ['rotate'], qualities: ['anti_rotation', 'stability'], planes: ['transverse'], laterality: 'unilateral', primary: ['obliques', 'transverse_abdominis'], secondary: ['rectus_abdominis', 'gluteus_medius'], joints: ['spinal_stabilization'], equipment: ['resistance_band'],
    intentions: ['stability', 'muscular_endurance', 'general_health'],
    cue: 'Band from the side at chest height; press straight out and do not let it turn you.',
    steps: ['Anchor a band at chest height and stand side-on to it, holding the band at your chest with both hands.', 'Press your hands straight out in front of you without letting your body rotate toward the anchor.', 'Bring your hands back in slowly. Finish the set, then face the other way.'] },
  { id: 'suitcase-carry', name: 'Suitcase Carry', aliases: ['single arm farmers carry', 'one arm farmers walk'], patterns: ['carry_gait'], qualities: ['anti_lateral_flexion', 'grip'], planes: ['frontal', 'sagittal'], laterality: 'ipsilateral', primary: ['obliques', 'quadratus_lumborum', 'wrist_flexors'], secondary: ['trapezius_upper', 'gluteus_medius'], joints: ['spinal_stabilization', 'grip', 'hip_extension', 'hip_flexion'], equipment: ['dumbbell', 'kettlebell'], anyOf: ['dumbbell', 'kettlebell'], impact: 'low', fatigue: 'moderate',
    intentions: ['max_strength', 'muscular_endurance', 'stability', 'conditioning', 'general_health'], tracking: ['load', 'distance', 'duration', 'side'],
    cue: 'One weight in one hand; walk tall without leaning.',
    steps: ['Pick up one dumbbell or kettlebell and stand tall with it at your side.', 'Walk with normal steps, keeping your shoulders level and not leaning toward or away from the weight.', 'Set it down, switch hands, and walk back.'] },
  { id: 'zercher-carry', name: 'Zercher Carry', patterns: ['carry_gait'], qualities: ['anti_flexion', 'grip'], primary: ['erector_spinae', 'rectus_abdominis', 'biceps_brachii'], secondary: ['trapezius_upper', 'rhomboids', 'gluteus_maximus'], joints: ['spinal_stabilization', 'elbow_flexion', 'hip_extension', 'hip_flexion'], equipment: ['barbell'], loadType: 'external_free_weight', skill: 'intermediate', impact: 'low', fatigue: 'high',
    intentions: ['max_strength', 'muscular_endurance', 'conditioning', 'stability'], tracking: ['load', 'distance', 'duration'],
    cue: 'Bar in the crooks of the elbows; stay upright and walk.',
    steps: ['Set a barbell in a rack at waist height and hook it in the crooks of your elbows, hands together in front of your chest.', 'Stand it up and walk with short steps, keeping your chest up and your back from rounding.', 'Return the bar to the rack.'] },
  { id: 'legless-rope-climb', name: 'Legless Rope Climb', patterns: ['pull'], vector: 'vertical', qualities: ['climb', 'grip'], primary: ['latissimus_dorsi', 'biceps_brachii', 'wrist_flexors'], secondary: ['brachialis', 'rectus_abdominis', 'teres_major'], joints: ['shoulder_adduction', 'shoulder_extension', 'elbow_flexion', 'grip', 'scapular_depression', 'scapular_downward_rotation'], equipment: ['rope'], modality: 'gymnastics', skill: 'advanced', impact: 'low', fatigue: 'high',
    intentions: ['max_strength', 'skill', 'muscular_endurance'], tracking: ['reps', 'duration'],
    cue: 'Climb hand over hand without using your legs.',
    steps: ['Start seated or standing under the rope and grip it with both hands.', 'Pull hand over hand, keeping your legs off the rope.', 'Come down hand under hand with control. Never slide.'] },

  /* ---------- eccentric emphasis ---------- */
  { id: 'nordic-hamstring-curl', name: 'Nordic Hamstring Curl', aliases: ['nordic curl', 'nordics'], patterns: ['hinge'], qualities: ['isolation'], primary: ['biceps_femoris', 'semitendinosus', 'semimembranosus'], secondary: ['gluteus_maximus', 'gastrocnemius'], joints: ['knee_flexion'], contraction: 'eccentric', skill: 'advanced', fatigue: 'high',
    intentions: ['max_strength', 'hypertrophy'],
    cue: 'Ankles held down, body straight from knee to head, lower as slowly as you can.',
    steps: ['Kneel on a pad with your ankles held down by a partner or hooked under something that will not move.', 'Keeping your hips straight, lower your body toward the floor as slowly as you can.', 'Catch yourself with your hands, push back up, and repeat.'] },
  { id: 'eccentric-pull-up', name: 'Eccentric Pull-Up', aliases: ['negative pull-up', 'negative pullups', 'pull-up negative'], patterns: ['pull'], vector: 'vertical', primary: ['latissimus_dorsi', 'teres_major'], secondary: ['biceps_brachii', 'brachialis', 'rhomboids', 'trapezius_lower'], joints: ['shoulder_adduction', 'shoulder_extension', 'elbow_flexion', 'scapular_depression', 'scapular_downward_rotation', 'grip'], equipment: ['pull_up_bar'], modality: 'gymnastics', contraction: 'eccentric', impact: 'low', fatigue: 'moderate',
    intentions: ['max_strength', 'hypertrophy', 'skill'], tracking: ['reps', 'duration', 'tempo'],
    cue: 'Start with your chin over the bar and lower for a slow count.',
    steps: ['Use a box or a jump to start with your chin over the bar.', 'Lower yourself as slowly as you can until your arms are straight.', 'Step back up to the top and repeat.'] },

  /* ---------- equipment variety ---------- */
  { id: 'safety-bar-squat', name: 'Safety Bar Squat', aliases: ['ssb squat', 'safety squat bar squat'], patterns: ['squat'], primary: ['rectus_femoris', 'vastus_lateralis', 'vastus_medialis', 'vastus_intermedius', 'gluteus_maximus'], secondary: ['erector_spinae', 'adductor_magnus', 'trapezius_upper'], joints: ['hip_extension', 'knee_extension', 'ankle_plantarflexion'], equipment: ['safety_bar'], modality: 'powerlifting', skill: 'intermediate', impact: 'low', fatigue: 'very_high', maxTestable: true,
    intentions: ['max_strength', 'hypertrophy'],
    cue: 'Handles in front, chest up, sit down between the hips.',
    steps: ['Set the safety bar on your upper back and hold the handles in front of your chest.', 'Brace, then sit down until your hips are below your knees, keeping your chest up.', 'Drive up through your whole foot to stand.'] },
];

export const AUTHORED_EXERCISES: Exercise[] = SPECS.map(build);
