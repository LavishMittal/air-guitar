// Finger illustrations use the same mapping as the gesture recognizer.
export const GESTURES = {
  C: {count:1,thumb:false}, G: {count:2,thumb:false},
  Am: {count:3,thumb:false}, F: {count:4,thumb:false},
  D: {count:1,thumb:true}, Em: {count:2,thumb:true},
  A: {count:3,thumb:true}, Dm: {count:4,thumb:true},
};

export function gestureDescription(name) {
  const {count,thumb}=GESTURES[name];
  return `Right hand: ${count} finger${count===1?'':'s'} up, thumb ${thumb?'out':'folded'}`;
}

export function handIcon(name) {
  const {count,thumb}=GESTURES[name];
  const lengths=[30,38,34,24];
  const fingers=lengths.map((length,i)=>{
    const x=13+i*10,top=i<count?44-length:39;
    return `<rect x="${x}" y="${top}" width="9" height="${51-top}" rx="4.5" fill="${i<count?'currentColor':'var(--folded-finger, #64705d)'}" opacity="${i<count?'.95':'.38'}"/>`;
  }).join('');
  const thumbShape=thumb
    ? '<path d="M48 53 62 37Q66 33 69 37Q71 40 68 44L54 64Z" fill="currentColor"/>'
    : '<path d="M49 52 29 46Q24 45 24 49Q24 52 29 54L47 61" fill="none" stroke="var(--folded-finger, #64705d)" stroke-width="7" stroke-linecap="round"/>';
  return `<svg class="hand-icon" viewBox="0 0 76 86" role="img" aria-label="${gestureDescription(name)}"><title>${gestureDescription(name)}</title><g transform="translate(76,0) scale(-1,1)">${fingers}<path d="M13 45H52V61Q52 72 44 76V83H24V75Q13 70 13 59Z" fill="currentColor" opacity=".8"/>${thumbShape}</g></svg>`;
}

export function playHandIcon(){
  return handIcon('D').replaceAll('Right hand: 1 finger up, thumb out','Left hand: index finger up, thumb out').replace('translate(76,0) scale(-1,1)','translate(0,0)');
}
