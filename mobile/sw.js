// SPDX-License-Identifier: Apache-2.0
// No caches. A stale dashboard must never appear connected.
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(windows=>
  windows.length?windows[0].focus():self.clients.openWindow('/')));
});
