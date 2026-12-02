// Envoltorio mínimo de IndexedDB. Almacenes: "tareas" (clave id) y "ajustes" (clave clave).

const NOMBRE = 'tareas-dia';
const VERSION = 1;
let conexion;

function abrir() {
  if (conexion) return conexion;
  conexion = new Promise((resolver, rechazar) => {
    const pet = indexedDB.open(NOMBRE, VERSION);
    pet.onupgradeneeded = () => {
      const db = pet.result;
      if (!db.objectStoreNames.contains('tareas')) db.createObjectStore('tareas', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('ajustes')) db.createObjectStore('ajustes', { keyPath: 'clave' });
    };
    pet.onsuccess = () => resolver(pet.result);
    pet.onerror = () => rechazar(pet.error);
  });
  return conexion;
}

async function operar(almacen, modo, accion) {
  const db = await abrir();
  return new Promise((resolver, rechazar) => {
    const tx = db.transaction(almacen, modo);
    const pet = accion(tx.objectStore(almacen));
    tx.oncomplete = () => resolver(pet?.result);
    tx.onerror = () => rechazar(tx.error);
  });
}

export const todos = (almacen) => operar(almacen, 'readonly', (s) => s.getAll());
export const obtener = (almacen, clave) => operar(almacen, 'readonly', (s) => s.get(clave));
export const guardar = (almacen, obj) => operar(almacen, 'readwrite', (s) => s.put(obj));
export const borrar = (almacen, clave) => operar(almacen, 'readwrite', (s) => s.delete(clave));
