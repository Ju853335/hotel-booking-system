/* ==================================================================
   DATA MODEL (in-memory only — resets on page reload)
   ================================================================== */
let hotels = [
  {
    id:'h1', name:'The Ivory Court', city:'Lahore',
    images:['https://picsum.photos/seed/ivorycourt1/800/500','https://picsum.photos/seed/ivorycourt2/800/500','https://picsum.photos/seed/ivorycourt3/800/500'],
    description:'A boutique property near the historic Walled City, blending Mughal-era courtyards with modern comfort.',
    facilities:['Free Wifi','Rooftop Pool','Breakfast Included','Airport Pickup','Spa'],
    rooms:[
      {id:'r1', type:'Deluxe Room', capacity:2, price:12000, total:5},
      {id:'r2', type:'Executive Suite', capacity:3, price:19500, total:3},
      {id:'r3', type:'Family Room', capacity:5, price:26000, total:2}
    ]
  },
  {
    id:'h2', name:'Karachi Bay Residency', city:'Karachi',
    images:['https://picsum.photos/seed/karachibay1/800/500','https://picsum.photos/seed/karachibay2/800/500'],
    description:'Seafront rooms with private balconies overlooking the Arabian Sea, minutes from Clifton Beach.',
    facilities:['Sea View','Free Wifi','Gym','Restaurant','Valet Parking'],
    rooms:[
      {id:'r4', type:'Standard Room', capacity:2, price:9500, total:8},
      {id:'r5', type:'Sea View Suite', capacity:2, price:17500, total:4}
    ]
  },
  {
    id:'h3', name:'Margalla Pines Hotel', city:'Islamabad',
    images:['https://picsum.photos/seed/margallapines1/800/500','https://picsum.photos/seed/margallapines2/800/500'],
    description:'Tucked against the Margalla Hills, offering quiet gardens and skyline views of the capital.',
    facilities:['Mountain View','Free Wifi','Breakfast Included','Conference Room'],
    rooms:[
      {id:'r6', type:'Deluxe Room', capacity:2, price:11000, total:6},
      {id:'r7', type:'Family Suite', capacity:4, price:21000, total:3}
    ]
  }
];

let bookings = []; // {id, ref, hotelId, hotelName, roomId, roomType, checkIn, checkOut, guests, name, cnic, phone, payment, nights, total, status, createdAt}

let state = {
  lastSearch:null,      // {city, checkIn, checkOut, guests}
  currentHotelId:null,
  activeImage:0,
  pendingBooking:null,  // holds room+hotel context while modal open
  editingHotelId:null
};

/* ==================================================================
   HELPERS
   ================================================================== */
function uid(prefix){ return prefix + Math.random().toString(36).slice(2,8); }

function fmtMoney(n){ return 'Rs. ' + n.toLocaleString(); }

function fmtDate(d){
  if(!d) return '';
  const dt = new Date(d + 'T00:00:00');
  return dt.toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
}

function nightsBetween(inD, outD){
  const a = new Date(inD+'T00:00:00'), b = new Date(outD+'T00:00:00');
  return Math.round((b-a)/86400000);
}

function rangesOverlap(aStart,aEnd,bStart,bEnd){
  return (aStart < bEnd) && (aEnd > bStart);
}

function showToast(msg){
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(t._timer);
  t._timer = setTimeout(()=>t.classList.remove('show'), 2600);
}

function openModal(id){ document.getElementById(id).classList.add('active'); }
function closeModal(id){ document.getElementById(id).classList.remove('active'); }

document.querySelectorAll('[data-close]').forEach(btn=>{
  btn.addEventListener('click', ()=> closeModal(btn.dataset.close));
});
document.querySelectorAll('.modal-overlay').forEach(ov=>{
  ov.addEventListener('click', e=>{ if(e.target === ov) ov.classList.remove('active'); });
});

/* ==================================================================
   NAVIGATION
   ================================================================== */
document.querySelectorAll('.nav-tabs button').forEach(btn=>{
  btn.addEventListener('click', ()=>{
    document.querySelectorAll('.nav-tabs button').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.view').forEach(v=>v.classList.remove('active'));
    document.getElementById('view-'+btn.dataset.view).classList.add('active');
    if(btn.dataset.view === 'history') renderHistory();
    if(btn.dataset.view === 'admin') renderAdminList();
    if(btn.dataset.view === 'search') showResultsList();
  });
});

/* ==================================================================
   STEP 1 + 2 : SEARCH & VIEW HOTEL DETAILS
   ================================================================== */
function populateCityList(){
  const dl = document.getElementById('city-list');
  const cities = [...new Set(hotels.map(h=>h.city))];
  dl.innerHTML = cities.map(c=>`<option value="${c}">`).join('');
}

function showResultsList(){
  document.getElementById('hotel-grid').style.display = 'grid';
  document.getElementById('results-title').style.display = 'block';
  document.getElementById('hotel-detail').style.display = 'none';
}

document.getElementById('search-form').addEventListener('submit', e=>{
  e.preventDefault();
  const city = document.getElementById('s-city').value.trim();
  const checkIn = document.getElementById('s-checkin').value;
  const checkOut = document.getElementById('s-checkout').value;
  const guests = parseInt(document.getElementById('s-guests').value || '1', 10);
  const errEl = document.getElementById('search-error');

  if(checkIn && checkOut && checkIn >= checkOut){
    errEl.textContent = 'Check-out date must be after check-in date.';
    errEl.style.display = 'block';
    return;
  }
  errEl.style.display = 'none';
  state.lastSearch = {city, checkIn, checkOut, guests};
  renderHotelGrid();
});

function renderHotelGrid(){
  const s = state.lastSearch;
  let list = hotels;
  if(s && s.city){
    list = list.filter(h => h.city.toLowerCase().includes(s.city.toLowerCase()));
  }
  if(s && s.guests){
    list = list.filter(h => h.rooms.some(r => r.capacity >= s.guests));
  }

  document.getElementById('results-title').textContent = s ? `Hotels in ${s.city || 'any city'}` : 'All hotels';
  document.getElementById('results-count').textContent = list.length + (list.length===1 ? ' hotel' : ' hotels');

  const grid = document.getElementById('hotel-grid');
  if(list.length === 0){
    grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1;">
        <h3>No hotels match your search</h3>
        <p>Try a different city or lower the guest count.</p>
      </div>`;
    return;
  }

  grid.innerHTML = list.map(h=>{
    const cheapest = Math.min(...h.rooms.map(r=>r.price));
    return `
    <div class="hotel-card" data-id="${h.id}">
      <img src="${h.images[0]}" alt="${h.name}">
      <div class="body">
        <div class="city-tag">${h.city}</div>
        <h3>${h.name}</h3>
        <div class="desc">${h.description}</div>
        <div class="meta-row">
          <div class="price-from">From <b>${fmtMoney(cheapest)}</b>/night</div>
          <button class="btn btn-secondary view-detail-btn" data-id="${h.id}">View details</button>
        </div>
      </div>
    </div>`;
  }).join('');

  grid.querySelectorAll('.view-detail-btn, .hotel-card').forEach(el=>{
    el.addEventListener('click', ()=> openHotelDetail(el.dataset.id));
  });
}

function openHotelDetail(hotelId){
  const h = hotels.find(x=>x.id===hotelId);
  if(!h) return;
  state.currentHotelId = hotelId;
  state.activeImage = 0;

  document.getElementById('hotel-grid').style.display = 'none';
  document.getElementById('results-title').style.display = 'none';
  document.getElementById('hotel-detail').style.display = 'block';

  document.getElementById('detail-city').textContent = h.city;
  document.getElementById('detail-name').textContent = h.name;
  document.getElementById('detail-desc').textContent = h.description;
  document.getElementById('detail-facilities').innerHTML = h.facilities.map(f=>`<span class="facility-chip">${f}</span>`).join('');

  document.getElementById('gallery-main').src = h.images[0];
  document.getElementById('gallery-thumbs').innerHTML = h.images.map((img,i)=>
    `<img src="${img}" class="${i===0?'active':''}" data-i="${i}">`).join('');
  document.querySelectorAll('#gallery-thumbs img').forEach(img=>{
    img.addEventListener('click', ()=>{
      document.getElementById('gallery-main').src = h.images[img.dataset.i];
      document.querySelectorAll('#gallery-thumbs img').forEach(t=>t.classList.remove('active'));
      img.classList.add('active');
    });
  });

  const s = state.lastSearch;
  const hintEl = document.getElementById('detail-dates-hint');
  if(s && s.checkIn && s.checkOut){
    hintEl.textContent = `Showing availability for ${fmtDate(s.checkIn)} → ${fmtDate(s.checkOut)}, ${s.guests} guest(s).`;
  } else {
    hintEl.textContent = 'Search with check-in/check-out dates to see live availability, or check a room below.';
  }

  renderRoomsPanel(h);
  window.scrollTo({top:0, behavior:'smooth'});
}

document.getElementById('back-to-results').addEventListener('click', showResultsList);

/* ==================================================================
   STEP 3 : ROOM AVAILABILITY
   ================================================================== */
function roomAvailability(hotel, room, checkIn, checkOut){
  if(!checkIn || !checkOut){
    return {available:true, remaining:room.total, unknownDates:true};
  }
  const overlapping = bookings.filter(b =>
    b.hotelId === hotel.id && b.roomId === room.id && b.status === 'confirmed' &&
    rangesOverlap(b.checkIn, b.checkOut, checkIn, checkOut)
  ).length;
  const remaining = room.total - overlapping;
  return {available: remaining > 0, remaining};
}

function renderRoomsPanel(hotel){
  const s = state.lastSearch;
  const panel = document.getElementById('rooms-panel');
  panel.innerHTML = hotel.rooms.map(r=>{
    const av = roomAvailability(hotel, r, s && s.checkIn, s && s.checkOut);
    const guestsOk = !s || !s.guests || r.capacity >= s.guests;
    let msg = '';
    if(av.unknownDates){
      msg = `<div class="avail-msg ok">${r.total} room(s) of this type in total</div>`;
    } else if(av.available && guestsOk){
      msg = `<div class="avail-msg ok">Available — ${av.remaining} room(s) left for your dates</div>`;
    } else if(!guestsOk){
      msg = `<div class="avail-msg no">Fits up to ${r.capacity} guest(s) — below your party size</div>`;
    } else {
      msg = `<div class="avail-msg no">Fully booked for the selected dates</div>`;
    }
    const canBook = av.available && guestsOk;
    return `
    <div class="room-card">
      <div>
        <div class="rtype">${r.type}</div>
        <div class="rcap">Sleeps up to ${r.capacity} guest(s)</div>
        ${msg}
      </div>
      <div class="rprice">${fmtMoney(r.price)}<span>per night</span></div>
      <button class="btn btn-primary" ${canBook?'':'disabled'} data-room="${r.id}">Book room</button>
    </div>`;
  }).join('');

  panel.querySelectorAll('button[data-room]').forEach(btn=>{
    btn.addEventListener('click', ()=> startBooking(hotel.id, btn.dataset.room));
  });
}

/* ==================================================================
   STEP 4 : BOOK ROOM
   ================================================================== */
function startBooking(hotelId, roomId){
  const s = state.lastSearch;
  if(!s || !s.checkIn || !s.checkOut){
    showToast('Please search with check-in and check-out dates first.');
    return;
  }
  const hotel = hotels.find(h=>h.id===hotelId);
  const room = hotel.rooms.find(r=>r.id===roomId);
  const nights = nightsBetween(s.checkIn, s.checkOut);
  const total = nights * room.price;

  state.pendingBooking = {hotel, room, checkIn:s.checkIn, checkOut:s.checkOut, guests:s.guests, nights, total};

  document.getElementById('booking-modal-sub').textContent =
    `${hotel.name} — ${room.type} · ${fmtDate(s.checkIn)} to ${fmtDate(s.checkOut)} (${nights} night${nights>1?'s':''})`;

  document.getElementById('cost-breakdown').innerHTML = `
    <div class="cost-line"><span>${fmtMoney(room.price)} × ${nights} night(s)</span><span>${fmtMoney(total)}</span></div>
    <div class="cost-line total"><span>Total due</span><span>${fmtMoney(total)}</span></div>
  `;

  document.getElementById('booking-form').reset();
  openModal('booking-modal-overlay');
}

document.getElementById('booking-form').addEventListener('submit', e=>{
  e.preventDefault();
  const pb = state.pendingBooking;
  if(!pb) return;

  // re-verify availability at submit time in case of race conditions
  const av = roomAvailability(pb.hotel, pb.room, pb.checkIn, pb.checkOut);
  if(!av.available){
    showToast('Sorry, this room was just booked out for those dates.');
    closeModal('booking-modal-overlay');
    renderRoomsPanel(pb.hotel);
    return;
  }

  const booking = {
    id: uid('bk_'),
    ref: 'SL-' + Math.random().toString(36).slice(2,7).toUpperCase(),
    hotelId: pb.hotel.id,
    hotelName: pb.hotel.name,
    roomId: pb.room.id,
    roomType: pb.room.type,
    checkIn: pb.checkIn,
    checkOut: pb.checkOut,
    guests: pb.guests,
    name: document.getElementById('b-name').value.trim(),
    cnic: document.getElementById('b-cnic').value.trim(),
    phone: document.getElementById('b-phone').value.trim(),
    payment: document.getElementById('b-payment').value,
    nights: pb.nights,
    total: pb.total,
    status: 'confirmed',
    createdAt: new Date().toISOString()
  };
  bookings.push(booking);

  closeModal('booking-modal-overlay');
  renderRoomsPanel(pb.hotel); // refresh availability counts

  /* ---------- STEP 5 : BOOKING CONFIRMATION ---------- */
  document.getElementById('confirm-details').innerHTML = ticketHTML(booking);
  openModal('confirm-modal-overlay');
});

document.getElementById('confirm-done-btn').addEventListener('click', ()=>{
  closeModal('confirm-modal-overlay');
});

/* ==================================================================
   TICKET STUB (shared by confirmation modal + booking history)
   ================================================================== */
function ticketHTML(b){
  return `
  <div class="ticket">
    <div class="notch top"></div>
    <div class="notch bottom"></div>
    <div class="stub-main">
      <h4>${b.hotelName}</h4>
      <div class="hotel-sub">${b.roomType} · Booked by ${b.name}</div>
      <div class="ticket-grid">
        <div>Check-in<b>${fmtDate(b.checkIn)}</b></div>
        <div>Check-out<b>${fmtDate(b.checkOut)}</b></div>
        <div>Guests<b>${b.guests}</b></div>
        <div>Nights<b>${b.nights}</b></div>
        <div>Phone<b>${b.phone}</b></div>
        <div>CNIC<b>${b.cnic}</b></div>
        <div>Payment<b>${b.payment}</b></div>
        <div>Total<b>${fmtMoney(b.total)}</b></div>
      </div>
      ${b.status==='confirmed' ? `<div class="actions"><button class="btn btn-danger cancel-btn" data-id="${b.id}">Cancel booking</button></div>` : ''}
    </div>
    <div class="stub-side">
      <div class="ref-label">Booking ref</div>
      <div class="ref mono">${b.ref}</div>
      <div class="status ${b.status}">${b.status}</div>
    </div>
  </div>`;
}

/* ==================================================================
   STEP 6 : BOOKING HISTORY   +   STEP 7 : CANCEL BOOKING
   ================================================================== */
function renderHistory(filterText){
  const list = document.getElementById('history-list');
  let items = [...bookings].sort((a,b)=> new Date(b.createdAt)-new Date(a.createdAt));
  if(filterText){
    const f = filterText.trim().toLowerCase();
    items = items.filter(b => b.phone.toLowerCase().includes(f) || b.cnic.toLowerCase().includes(f));
  }
  if(items.length === 0){
    list.innerHTML = `<div class="empty-state">
      <h3>No bookings found</h3>
      <p>${filterText ? 'No bookings match that phone or CNIC.' : 'Book a room and it will show up here.'}</p>
    </div>`;
    return;
  }
  list.innerHTML = items.map(ticketHTML).join('');
  list.querySelectorAll('.cancel-btn').forEach(btn=>{
    btn.addEventListener('click', ()=> cancelBooking(btn.dataset.id));
  });
}

function cancelBooking(id){
  const b = bookings.find(x=>x.id===id);
  if(!b) return;
  if(!confirm(`Cancel booking ${b.ref} for ${b.name}?`)) return;
  b.status = 'cancelled';
  showToast(`Booking ${b.ref} cancelled.`);
  renderHistory(document.getElementById('history-filter').value);
  if(state.currentHotelId){
    const h = hotels.find(x=>x.id===state.currentHotelId);
    if(h) renderRoomsPanel(h);
  }
}

document.getElementById('history-search-btn').addEventListener('click', ()=>{
  renderHistory(document.getElementById('history-filter').value);
});
document.getElementById('history-clear-btn').addEventListener('click', ()=>{
  document.getElementById('history-filter').value = '';
  renderHistory();
});

/* ==================================================================
   STEP 8 : MANAGE HOTELS (ADMIN)
   ================================================================== */
function newRoomRow(data){
  const row = document.createElement('div');
  row.className = 'room-row';
  row.innerHTML = `
    <input class="rr-type" placeholder="Room type" value="${data?.type||''}" required>
    <input class="rr-cap" type="number" min="1" placeholder="Cap" value="${data?.capacity||2}" required>
    <input class="rr-price" type="number" min="0" placeholder="Price/night" value="${data?.price||''}" required>
    <input class="rr-total" type="number" min="1" placeholder="Qty" value="${data?.total||1}" required>
    <button type="button" class="small-x" title="Remove">&times;</button>
  `;
  row.querySelector('.small-x').addEventListener('click', ()=> row.remove());
  document.getElementById('room-rows').appendChild(row);
}

document.getElementById('add-room-row').addEventListener('click', ()=> newRoomRow());

function resetHotelForm(){
  document.getElementById('hotel-form').reset();
  document.getElementById('h-id').value = '';
  document.getElementById('room-rows').innerHTML = '';
  newRoomRow();
  document.getElementById('admin-form-title').textContent = 'Add a hotel';
  document.getElementById('hotel-form-submit').textContent = 'Save hotel';
  document.getElementById('hotel-form-cancel').style.display = 'none';
  state.editingHotelId = null;
}
newRoomRow(); // seed one empty row on load

document.getElementById('hotel-form-cancel').addEventListener('click', resetHotelForm);

document.getElementById('hotel-form').addEventListener('submit', e=>{
  e.preventDefault();
  const name = document.getElementById('h-name').value.trim();
  const city = document.getElementById('h-city').value.trim();
  const desc = document.getElementById('h-desc').value.trim();
  const imagesRaw = document.getElementById('h-images').value.trim();
  const facilitiesRaw = document.getElementById('h-facilities').value.trim();

  const images = imagesRaw ? imagesRaw.split(',').map(s=>s.trim()).filter(Boolean) : [];
  const facilities = facilitiesRaw ? facilitiesRaw.split(',').map(s=>s.trim()).filter(Boolean) : [];

  const roomRows = [...document.querySelectorAll('#room-rows .room-row')];
  if(roomRows.length === 0){
    showToast('Add at least one room type.');
    return;
  }
  const rooms = roomRows.map((row,i)=>({
    id: row.dataset.roomId || uid('r_'),
    type: row.querySelector('.rr-type').value.trim() || 'Standard Room',
    capacity: parseInt(row.querySelector('.rr-cap').value,10) || 1,
    price: parseFloat(row.querySelector('.rr-price').value) || 0,
    total: parseInt(row.querySelector('.rr-total').value,10) || 1
  }));

  if(images.length === 0) images.push(`https://picsum.photos/seed/${encodeURIComponent(name||'hotel')}/800/500`);

  if(state.editingHotelId){
    const h = hotels.find(x=>x.id===state.editingHotelId);
    Object.assign(h, {name, city, description:desc, images, facilities, rooms});
    showToast('Hotel updated.');
  } else {
    hotels.push({id: uid('h_'), name, city, description:desc, images, facilities, rooms});
    showToast('Hotel added.');
  }

  resetHotelForm();
  populateCityList();
  renderAdminList();
  renderHotelGrid();
});

function editHotel(hotelId){
  const h = hotels.find(x=>x.id===hotelId);
  if(!h) return;
  state.editingHotelId = hotelId;
  document.getElementById('h-id').value = h.id;
  document.getElementById('h-name').value = h.name;
  document.getElementById('h-city').value = h.city;
  document.getElementById('h-desc').value = h.description;
  document.getElementById('h-images').value = h.images.join(', ');
  document.getElementById('h-facilities').value = h.facilities.join(', ');
  document.getElementById('room-rows').innerHTML = '';
  h.rooms.forEach(r=>{
    newRoomRow(r);
    document.querySelector('#room-rows .room-row:last-child').dataset.roomId = r.id;
  });
  document.getElementById('admin-form-title').textContent = 'Edit hotel';
  document.getElementById('hotel-form-submit').textContent = 'Save changes';
  document.getElementById('hotel-form-cancel').style.display = 'block';
  window.scrollTo({top:0, behavior:'smooth'});
}

function deleteHotel(hotelId){
  const h = hotels.find(x=>x.id===hotelId);
  if(!h) return;
  const activeBookings = bookings.filter(b=>b.hotelId===hotelId && b.status==='confirmed').length;
  const msg = activeBookings > 0
    ? `${h.name} has ${activeBookings} active booking(s). Delete anyway? This will also cancel those bookings.`
    : `Delete ${h.name}? This cannot be undone.`;
  if(!confirm(msg)) return;
  bookings.forEach(b=>{ if(b.hotelId===hotelId) b.status = 'cancelled'; });
  hotels = hotels.filter(x=>x.id!==hotelId);
  if(state.currentHotelId === hotelId){ state.currentHotelId = null; showResultsList(); }
  showToast('Hotel deleted.');
  renderAdminList();
  renderHotelGrid();
  populateCityList();
}

function renderAdminList(){
  document.getElementById('admin-count').textContent = hotels.length + (hotels.length===1?' hotel':' hotels');
  const list = document.getElementById('admin-hotel-list');
  if(hotels.length === 0){
    list.innerHTML = `<div class="empty-state"><h3>No hotels yet</h3><p>Add your first hotel using the form.</p></div>`;
    return;
  }
  list.innerHTML = hotels.map(h=>`
    <div class="admin-hotel-card">
      <img src="${h.images[0]}" alt="${h.name}">
      <div class="info">
        <div class="city-tag">${h.city}</div>
        <h4>${h.name}</h4>
        <div class="rooms-mini">${h.rooms.map(r=>`${r.type} · ${fmtMoney(r.price)}/night · qty ${r.total}`).join(' &nbsp;|&nbsp; ')}</div>
      </div>
      <div class="actions">
        <button class="btn btn-secondary" data-edit="${h.id}">Edit</button>
        <button class="btn btn-danger" data-del="${h.id}">Delete</button>
      </div>
    </div>
  `).join('');
  list.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click', ()=>editHotel(b.dataset.edit)));
  list.querySelectorAll('[data-del]').forEach(b=>b.addEventListener('click', ()=>deleteHotel(b.dataset.del)));
}

/* ==================================================================
   INIT
   ================================================================== */
(function init(){
  const today = new Date();
  const inD = new Date(today); inD.setDate(inD.getDate()+1);
  const outD = new Date(today); outD.setDate(outD.getDate()+3);
  document.getElementById('s-checkin').value = inD.toISOString().slice(0,10);
  document.getElementById('s-checkout').value = outD.toISOString().slice(0,10);

  populateCityList();
  renderHotelGrid();
  renderAdminList();
})();