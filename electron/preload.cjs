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
  // Control Panel actions
  getStatus: () => ipcRenderer.invoke("pet:get-status"),
  addPet: () => ipcRenderer.invoke("pet:add"),
  removePet: () => ipcRenderer.invoke("pet:remove"),
  onStatusUpdate: (callback) => subscribe("pet:status-update", callback),

  // Floating Pet window actions
  getPetState: () => ipcRenderer.invoke("pet:get-render-state"),
  onPetState: (callback) => subscribe("pet:render-state", callback),
  petClicked: () => ipcRenderer.send("pet:click"),
  dragStart: (screenX, screenY) =>
    ipcRenderer.send("pet:drag-start", { screenX, screenY }),
  dragMove: (screenX, screenY) =>
    ipcRenderer.send("pet:drag-move", { screenX, screenY }),
  dragEnd: () => ipcRenderer.send("pet:drag-end"),
});
