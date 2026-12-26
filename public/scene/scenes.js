// The five crime scenes: where the body lies, where every clue is, and what the notebook calls them.
// Distances are in metres. x runs along the train, windows are at -z. Must match server/stories.js.
export const bayX = (n) => -4.65 + (n - 1) * 2.3;
const [b1, b2, b3, b4] = [1, 2, 3, 4].map(bayX);

// `at` is the part of the coach, `label` the name that floats over it, `use` things that always stand in the coach,
// `add` a thing that is only there in this story, `view` where to stand and `look` what to look at.
const BAGS = { at: 'bay1', label: 'The bags', use: ['bag1', 'bag2', 'bag3'], view: [b1, 0.42], look: [b1 + 0.05, 0.45, 1.3] };
const DUSTBIN = { at: 'pantry', label: 'The dustbin', use: ['dustbin'], view: [5.2, 0.55], look: [5.25, 0.32, 0] };
const COUNTER = { at: 'pantry', use: ['clipboard'], view: [4.6, 0.3], look: [4.62, 0.92, -0.42] };
const SEAT = { at: 'front', add: ['made_list', 5.88, 0.475, -1.22, { size: 0.31, turn: 0.4 }], view: [5.95, -0.35], look: [5.88, 0.5, -1.2] };

export const SCENES = {
  berth: {
    at: 'bay2', body: { x: b2 - 0.83, y: 0.58, z: 0.2, turn: 0 }, view: [b2, -0.35], first: { x: b2 + 0.12, z: 0.62, r: Math.PI + 0.42, pitch: -0.3 },
    found: 'The body is in compartment 2.', access: 'Went to the pantry', mark: 'Mark on the body', rule: 'The murderer cannot prove where they were, went to the pantry for the weapon, and left the mark on the body. Only one person fits all three.',
    things: { bin: DUSTBIN, register: { ...COUNTER, label: 'The register' }, luggage: BAGS },
  },
  tea: {
    at: 'pantry', body: { x: 5.35, y: 0.11, z: 0.07, turn: Math.PI / 2 }, view: [4.35, 0.78], first: { x: 3.45, z: 0.72, to: [4.7, 0.35, -0.1] }, stop: { x: 4.45, z: 0.85 }, hide: ['dustbin', 'crate'],
    found: 'The body is on the pantry floor.', access: 'Had the key of the medicine box', mark: 'Drinks tea like the murderer', rule: 'The murderer cannot prove where they were, had the key of the medicine box, and drinks tea like the person at the second cup. Only one person fits all three.',
    things: { bin: { at: 'bay2', label: 'The flask', use: ['flask'], view: [b2 + 0.05, -0.72], look: [b2 + 0.16, 0.86, -1.5] }, register: { at: 'front', label: 'The medicine box', use: ['medicine'], view: [6.05, 0.62], look: [5.95, 0.25, 1.3] }, luggage: { ...COUNTER, view: [4.6, 0.42], label: 'The tea orders' } },
  },
  door: {
    at: 'back', body: { x: -8.5, y: 0.11, z: 0.42, turn: 0 }, view: [-7.95, 0.2], first: { x: -7.75, z: 1.05, to: [-8.3, 0.35, -0.75] }, stop: { x: -7.85, z: 0.9 }, hide: ['can'],
    found: 'The body is by the back door.', access: 'Had the key of the back door', mark: 'Shoes like the marks', rule: 'The murderer cannot prove where they were, had the key of the back door, and wears the shoes that left the marks. Only one person fits all three.',
    things: { bin: { at: 'wash', label: 'The water can', add: ['metal_jug', -7.12, 0, 1.36, { size: 0.5, turn: 0.8 }], view: [-7.0, 0.6], look: [-7.12, 0.3, 1.36] }, register: { ...SEAT, label: 'The key book' }, luggage: { at: 'bay4', label: 'The shoe-shine box', use: ['crate4'], view: [b4 - 0.55, 0.5], look: [b4 - 0.8, 0.2, 1.3] } },
  },
  mirror: {
    at: 'wash', body: { x: -5.98, y: 0.11, z: 0.98, turn: Math.PI / 2 }, view: [-6.62, 0.36], first: { x: -5.85, z: 0.34, to: [-6.75, 1.02, 1.4] }, stop: { x: -6.3, z: 0.33, look: [-6.65, 0.95, 1.4] },
    found: 'The body is on the floor at the washbasin.', access: 'Looked in the lost property box', mark: 'Fits the word on the mirror', rule: 'The murderer cannot prove where they were, looked in the lost property box, and fits what the victim wrote on the mirror. Only one person fits all three.',
    things: { bin: { at: 'back', label: 'The rubbish bag', use: ['rubbish'], view: [-8.6, 0.62], look: [-9.0, 0.25, 1.35] }, register: { at: 'front', label: 'The lost property box', use: ['lost'], view: [7.0, 0.6], look: [7.4, 0.25, 1.25] }, luggage: { ...SEAT, label: 'The passenger list' } },
  },
  trap: {
    at: 'front', body: { x: 7.12, y: 0.11, z: 0.72, turn: 0 }, view: [6.5, 0.35], first: { x: 6.0, z: 0.85, to: [7.25, 0.65, -0.6] }, stop: { x: 6.05, z: 0.9 },
    found: 'The body is under the fuse box.', access: 'Opened the tool box', mark: 'Has paper like the note', rule: 'The murderer cannot prove where they were, opened the electrician\'s tool box, and has the same paper as the note. Only one person fits all three.',
    things: { bin: DUSTBIN, register: { at: 'bay4', label: 'The tool box', use: ['crate4'], view: [b4 - 0.55, 0.5], look: [b4 - 0.8, 0.2, 1.3] }, luggage: BAGS },
  },
};
export const PROOFS = {
  fuse: { at: 'front', label: 'The fuse box', use: ['torch'], view: [7.0, -0.85], look: [7.65, 1.2, -0.95] },
  tape: { at: 'bay3', label: 'The tape recorder', use: ['recorder'], view: [b3 - 0.55, 0.5], look: [b3 - 0.75, 0.62, 1.32] },
  fine: { at: 'front', label: 'The book of fines', add: ['made_fines', 5.88, 0.475, -1.22, { size: 0.3, turn: 0.4 }], view: SEAT.view, look: SEAT.look },
};
export const PAPERS = { diary: { label: 'The diary', model: 'binder_notebook', size: 0.27 }, letter: { label: 'The letter', model: 'made_letter', size: 0.27 }, telegram: { label: 'The telegram', model: 'made_telegram', size: 0.25 } };
export const SPOTS = {
  back: { at: 'back', put: [-8.45, 0.012, -0.72], view: [-8.4, 0.1] }, wash: { at: 'wash', put: [-6.28, 0.004, 1.2], view: [-6.3, 0.5] },
  pantry: { at: 'pantry', put: [4.35, 0.004, -0.02], view: [4.35, 0.6] }, bay2: { at: 'bay2', put: [b2 - 0.1, 0.004, -0.62], view: [b2 + 0.05, 0.25] },
};
// Every clue of this ride: id -> { at, label, … }. `scene`, `secret` come from the server.
export function clues({ scene, secret }) {
  const story = SCENES[scene.story]; const spot = SPOTS[secret.spot]; const paper = PAPERS[scene.paper];
  return {
    body: { at: story.at, label: 'The body', view: story.view }, ...story.things, fuse: PROOFS[scene.proof],
    diary: { at: 'bay2', label: paper.label, add: [paper.model, b2 - 0.02, 0.752, -1.36, { size: paper.size, turn: 0.35 }], view: [b2 + 0.02, -0.78], look: [b2 - 0.02, 0.76, -1.36] },
    secret: { at: spot.at, label: 'Something on the floor', view: spot.view, look: [spot.put[0], 0.05, spot.put[2]] },
  };
}
