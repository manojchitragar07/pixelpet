const { contextBridge, ipcRenderer } = require("electron");

function subscribe(channel, callback) {
  if (typeof callback !== "function") {
    return () => {};
  }
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld("pixelPetAPI", {
  // Authentication & User Account (main process keeps secrets & tokens isolated)
  getAuthState: () => ipcRenderer.invoke("auth:get-state"),
  register: (payload) => ipcRenderer.invoke("auth:register", payload),
  login: (payload) => ipcRenderer.invoke("auth:login", payload),
  resetPassword: (email) => ipcRenderer.invoke("auth:reset-password", email),
  logout: () => ipcRenderer.invoke("auth:logout"),
  updateProfile: (payload) => ipcRenderer.invoke("auth:update-profile", payload),
  changePassword: (payload) => ipcRenderer.invoke("auth:change-password", payload),
  updatePreferences: (payload) =>
    ipcRenderer.invoke("auth:update-preferences", payload),
  deleteAccount: (payload) => ipcRenderer.invoke("auth:delete-account", payload),
  onAuthUpdate: (callback) => subscribe("auth:state-update", callback),

  // Control Panel & Multi-Pet Management
  getStatus: () => ipcRenderer.invoke("pet:get-roster"),
  getRosterState: () => ipcRenderer.invoke("pet:get-roster"),
  addPet: (speciesId = "mochi") => ipcRenderer.invoke("pet:add", speciesId),
  addPets: (speciesIds) => ipcRenderer.invoke("pet:add-many", speciesIds),
  removePet: (petId = null) => ipcRenderer.invoke("pet:remove", petId),
  removeAllPets: () => ipcRenderer.invoke("pet:remove-all"),
  togglePausePet: (petId) => ipcRenderer.invoke("pet:toggle-pause", petId),
  updatePetSettings: (petId, settings) =>
    ipcRenderer.invoke("pet:update-settings", { petId, settings }),
  onStatusUpdate: (callback) => subscribe("pet:roster-update", callback),
  onRosterUpdate: (callback) => subscribe("pet:roster-update", callback),

  // Transparent Multi-Pet Desktop Layer
  getRenderFrame: () => ipcRenderer.invoke("pet-layer:get-frame"),
  onRenderFrame: (callback) => subscribe("pet-layer:frame", callback),
  petClicked: (petId) => ipcRenderer.send("pet-layer:click", petId),
  dragStart: (petId, screenX, screenY) =>
    ipcRenderer.send("pet-layer:drag-start", { petId, screenX, screenY }),
  dragMove: (petId, screenX, screenY) =>
    ipcRenderer.send("pet-layer:drag-move", { petId, screenX, screenY }),
  dragEnd: (petId) => ipcRenderer.send("pet-layer:drag-end", petId),
});
