// The passengers: ready-made people from Microsoft Rocketbox, with walking, sitting and talking animations.
import { THREE, clamp, ease, isPhone, model, warm } from './kit.js';
import { clone } from '/vendor/addons/utils/SkeletonUtils.js';

const LEVEL = isPhone ? 'low' : 'mid'; // one light model has a broken mouth, so it always uses 'mid'
const REST = { female: 0.9233, male: 0.8952 }; // hip height of the people the animations were made with
const UPPER = /Spine1|Spine2|Neck|Head|Clavicle|UpperArm|Forearm|Hand|Finger/;
const clips = {};

async function animations(gender) {
  clips[gender] ??= model(`people/anims-${gender}`).then(({ animations: list }) => {
    const all = Object.fromEntries(list.map((c) => [c.name, c]));
    // Somebody sitting down talks with the upper body only.
    const part = (c, name, keep) => new THREE.AnimationClip(name, c.duration, c.tracks.filter((t) => keep(t.name)));
    all.talk_sitting = part(all.talk, 'talk_sitting', (n) => /UpperArm|Forearm|Hand|Finger|Clavicle|Neck|Head/.test(n));
    all.legs = part(all.sit_chair_idle, 'legs', (n) => !UPPER.test(n) || /Spine/.test(n));
    return all;
  });
  return clips[gender];
}

const a = new THREE.Vector3(); const b = new THREE.Vector3(); const q = new THREE.Quaternion(); const q2 = new THREE.Quaternion(); const e = new THREE.Euler();

export class Person {
  constructor(scene, { id, model: name, gender, pose = 'stand', level = LEVEL }) {
    this.detail = level;
    this.root = new THREE.Group(); this.root.userData.person = id; scene.add(this.root);
    this.id = id; this.name = name; this.gender = gender; this.pose = pose;
    this.level = 0; this.blink = 2 + Math.random() * 3; this.gaze = null; this.turnTo = null; this.head = { yaw: 0, pitch: 0 };
    this.ready = this.load();
  }

  async load() {
    const [file, all] = await Promise.all([model(`people/${this.name}.${this.name === 'Medical_Female_02' ? 'mid' : this.detail}`), animations(this.gender)]);
    if (this.gone) return;
    const body = this.body = clone(file.scene);
    body.visible = false; this.root.add(body);
    body.traverse((o) => {
      if (o.isBone && /Head$/.test(o.name)) this.skull = o;
      if (o.isBone && /Pelvis$/.test(o.name)) this.pelvis = o;
      if (o.isBone && /_[LR]Eye$/.test(o.name)) (this.eyes ??= []).push({ bone: o, rest: o.quaternion.clone() });
      if (!o.isMesh) return;
      o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
      if (o.morphTargetDictionary) { this.face = o; o.morphTargetInfluences = o.morphTargetInfluences.map(() => 0); }
      for (const m of [o.material].flat()) { m.envMapIntensity = 0.75; if (m.roughness < 0.45) m.roughness = 0.45; }
    });
    const faces = []; body.traverse((o) => { if (o.morphTargetDictionary) faces.push(o); }); this.faces = faces;
    this.mixer = new THREE.AnimationMixer(body);
    const scale = this.pelvis.position.length() / REST[this.gender] || 1;
    this.scale = scale;
    this.actions = {};
    this.all = all;
    this.play(this.pose === 'sit' ? 'sit_chair_idle' : 'idle_breathe', 0);
    if (this.pose === 'dead') this.lieDown();
    this.mixer.update(Math.random() * 5);
    await warm(body); body.visible = true;
    this.loaded = true;
  }

  action(name) {
    if (!this.actions[name]) {
      const clip = this.all[name].clone();
      // Other people are taller or shorter: move the hips to fit.
      for (const t of clip.tracks) if (/Pelvis\.position$/.test(t.name)) t.values = t.values.map((x) => x * this.scale);
      this.actions[name] = this.mixer.clipAction(clip);
    }
    return this.actions[name];
  }

  play(name, fade = 0.35) {
    if (this.current === name || !this.all) return;
    const next = this.action(name).reset().setEffectiveWeight(1).play();
    if (this.current && fade) next.crossFadeFrom(this.action(this.current), fade, false);
    else if (this.current) this.action(this.current).stop();
    this.current = name;
  }

  // Lies on the back with closed eyes.
  lieDown() {
    this.body.rotation.x = -Math.PI / 2;
    this.set(/EyeBlink/, 1); this.set(/JawOpen/, 0.12);
  }

  set(match, value) {
    const found = (this.shapes ??= {})[match.source] ??= (this.faces ?? []).flatMap((f) => Object.entries(f.morphTargetDictionary).filter(([k]) => match.test(k)).map(([, i]) => [f.morphTargetInfluences, i]));
    for (const [face, i] of found) face[i] = value;
  }

  // What this person is doing now.
  want({ walking = false, talking = false }) {
    if (!this.loaded || this.pose === 'dead') return;
    if (this.pose === 'sit') {
      if (talking !== Boolean(this.gesture)) {
        this.gesture = talking ? this.action('talk_sitting') : null;
        const g = this.action('talk_sitting');
        if (talking) { g.reset().setEffectiveWeight(1).fadeIn(0.4).play(); this.swap('legs'); } else { g.fadeOut(0.5); this.swap('sit_chair_idle'); }
      }
      return;
    }
    this.play(walking ? 'walk' : talking ? 'talk' : this.idle ?? 'idle');
  }
  swap(name) { if (this.current !== name) { const at = this.action(this.current).time; this.play(name, 0.45); this.action(name).time = at % this.all[name].duration; } }

  headAt(out) { if (this.skull) return this.skull.getWorldPosition(out).add(b.set(0, 0.06, 0)); return out.copy(this.root.position).add(b.set(0, 1.55, 0)); }

  update(dt, watch) {
    if (!this.loaded) return;
    if (this.pose === 'dead') return;
    if (this.walkSpeed) this.action('walk').timeScale = this.walkSpeed / 1.25;
    this.mixer.update(dt);
    // The hips stay where the person is; the walk itself comes from the game.
    if (this.current === 'walk' || this.current === 'idle') { this.pelvis.position.x = 0; }
    // Look at whoever is close by, as far as a neck can turn.
    if (this.skull) {
      let yaw = 0; let pitch = 0;
      if (watch) {
        this.headAt(a); b.copy(watch).sub(a);
        const facing = this.root.rotation.y;
        yaw = Math.atan2(b.x, b.z) - facing; yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
        pitch = Math.atan2(b.y, Math.hypot(b.x, b.z));
        if (Math.abs(yaw) > 1.9) { yaw = 0; pitch = 0; }
        yaw = clamp(yaw, -1.05, 1.05); pitch = clamp(pitch, -0.4, 0.45);
      }
      this.head.yaw = ease(this.head.yaw, yaw, 4, dt); this.head.pitch = ease(this.head.pitch, pitch, 4, dt);
      if (Math.abs(this.head.yaw) + Math.abs(this.head.pitch) > 0.01) {
        const parent = this.skull.parent; parent.getWorldQuaternion(q);
        const world = q.clone().multiply(this.skull.quaternion);
        this.root.getWorldQuaternion(q2);
        const turn = q2.clone().multiply(new THREE.Quaternion().setFromEuler(e.set(-this.head.pitch, this.head.yaw, 0, 'YXZ'))).multiply(q2.clone().invert());
        this.skull.quaternion.copy(q.invert().multiply(turn.multiply(world)));
      }
    }
    this.eyeing = ease(this.eyeing ?? 0, watch ? 1 : 0, 6, dt);
    for (const { bone, rest } of this.eyes ?? []) bone.quaternion.slerp(rest, this.eyeing);
    // Blinking and the mouth
    this.blink -= dt; if (this.blink < -0.14) this.blink = 2 + Math.random() * 4;
    this.set(/EyeBlink/, this.blink < 0 ? Math.sin(clamp(-this.blink / 0.14) * Math.PI) : 0);
    this.level = ease(this.level, this.voice ?? 0, 18, dt);
    if (this.level > 0.01 || this.spoke) {
      this.t = (this.t ?? 0) + dt; const l = this.level;
      this.set(/JawOpen/, l * 0.1); this.set(/_aa$/, l * (0.2 + 0.18 * Math.sin(this.t * 11))); this.set(/_O$/, l * (0.28 + 0.28 * Math.sin(this.t * 7.3 + 1))); this.set(/_E$/, l * (0.3 + 0.3 * Math.sin(this.t * 9.1 + 2)));
      this.spoke = l > 0.01;
    }
  }

  remove() { this.gone = true; this.root.removeFromParent(); this.mixer?.stopAllAction(); }
}
