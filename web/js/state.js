const STORE_KEY = "weebstream-progress-v1";
const getProgress = () => JSON.parse(localStorage.getItem(STORE_KEY) || "{}");
function saveProgress(id, position, duration){
  const p = getProgress();
  p[id] = {position, duration, completed: duration > 0 && position/duration >= .9, updated: Date.now()};
  localStorage.setItem(STORE_KEY, JSON.stringify(p));
}
function progressFor(id){ return getProgress()[id] || null; }