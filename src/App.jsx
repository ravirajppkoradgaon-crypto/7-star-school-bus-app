import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from './supabase';

function base64UrlToUint8Array(value) {
  const padding = '='.repeat((4 - value.length % 4) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = window.atob(base64);
  return Uint8Array.from(raw, char => char.charCodeAt(0));
}


function StarLiveMap({ location, student, visible }) {
  const mapElement = useRef(null);
  const mapInstance = useRef(null);
  const markers = useRef([]);
  useEffect(() => {
    if (!mapElement.current || mapInstance.current) return;
    const map = L.map(mapElement.current, { zoomControl: false, scrollWheelZoom: true }).setView([19.2, 75.0], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    mapInstance.current = map;
    const timer = setTimeout(() => map.invalidateSize(), 150);
    return () => { clearTimeout(timer); map.remove(); mapInstance.current = null; };
  }, []);
  useEffect(() => {
    if (!visible || !mapInstance.current) return;
    const map = mapInstance.current;
    const refreshSize = () => map.invalidateSize({ animate: false });
    const first = setTimeout(refreshSize, 180);
    const second = setTimeout(refreshSize, 650);
    return () => { clearTimeout(first); clearTimeout(second); };
  }, [visible]);
  useEffect(() => {
    const map = mapInstance.current;
    if (!map) return;
    markers.current.forEach(marker => marker.remove());
    markers.current = [];
    const points = [];
    const addPoint = (lat, lng, emoji, label, className) => {
      const nlat = Number(lat), nlng = Number(lng);
      if (!Number.isFinite(nlat) || !Number.isFinite(nlng) || !lat || !lng) return;
      const marker = L.marker([nlat, nlng], { icon: L.divIcon({
        className: 'star-map-marker',
        html: '<span class="' + className + '">' + emoji + '</span>',
        iconSize: [42, 42], iconAnchor: [21, 21]
      }) }).addTo(map).bindPopup('<b>' + label + '</b>');
      markers.current.push(marker); points.push([nlat, nlng]);
    };
    if (location) addPoint(location.latitude, location.longitude, '🚌', 'बसचे थेट स्थान', 'bus-pin');
    addPoint(student?.pickup_latitude, student?.pickup_longitude, '🏠', 'पिकअप पॉइंट', 'home-pin');
    addPoint(student?.drop_latitude, student?.drop_longitude, '🎒', 'ड्रॉप पॉइंट', 'school-pin');
    if (points.length > 1) map.fitBounds(points, { padding: [35, 35], maxZoom: 15 });
    else if (points.length === 1) map.setView(points[0], 15);
    else map.setView([19.2, 75.0], 11);
    setTimeout(() => map.invalidateSize(), 100);
  }, [location?.latitude, location?.longitude, student?.pickup_latitude, student?.pickup_longitude, student?.drop_latitude, student?.drop_longitude]);
  return <div className="star-map-shell">
    <div className="star-map-topline"><span>⭐ ७ STAR LIVE MAP</span><small>OpenStreetMap • Google Maps नाही</small></div>
    <div ref={mapElement} className="star-live-map" />
    <div className="star-map-legend"><span>🚌 बसचे स्थान</span><span>🏠 पिकअप</span><span>🎒 ड्रॉप</span></div>
  </div>;
}

export default function App() {
  const [language, setLanguage] = useState(() => localStorage.getItem('7star-language') || 'en');
  const [session, setSession] = useState(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [parentPin, setParentPin] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinInputs, setPinInputs] = useState({});
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [busRoutes, setBusRoutes] = useState([]);
  const [routeDirection, setRouteDirection] = useState('to_school');
  const [students, setStudents] = useState([]);
  const [trip, setTrip] = useState(null);
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [feeRecords, setFeeRecords] = useState([]);
  const [feePayments, setFeePayments] = useState([]);
  const [parentStudents, setParentStudents] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceReportDate, setAttendanceReportDate] = useState(() => new Date().toLocaleDateString('en-CA'));
  const [parentAbsences, setParentAbsences] = useState([]);
  const [driverAbsences, setDriverAbsences] = useState([]);
  const [adminAbsences, setAdminAbsences] = useState([]);
  const [schoolNotices, setSchoolNotices] = useState([]);
  const [noticeForm, setNoticeForm] = useState({ notice_type: 'bus_delay', title: '', message: '', delay_minutes: '20', target_type: 'all', target_bus_id: '', target_route_id: '', expires_hours: '24' });
  const [noticeBusy, setNoticeBusy] = useState(false);
  const [absenceDate, setAbsenceDate] = useState(new Date().toLocaleDateString('en-CA'));
  const [absenceReason, setAbsenceReason] = useState('');
  const [absenceStudentId, setAbsenceStudentId] = useState('');
  const [absenceBusy, setAbsenceBusy] = useState(false);
  const [latestLocations, setLatestLocations] = useState([]);
  const [gpsMessage, setGpsMessage] = useState('');
  const gpsWatchId = useRef(null);
  const notifiedArrivalKeys = useRef(new Set());
  const arrivalProgressRef = useRef(new Map());
  const [arrivalAlerts, setArrivalAlerts] = useState([]);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushSetupBusy, setPushSetupBusy] = useState(false);
  const [pushSetupDone, setPushSetupDone] = useState(false);
  const lastGpsSentAt = useRef(0);
  const [feeForm, setFeeForm] = useState({ student_id: '', academic_year: new Date().toISOString().slice(0,7), total_fee: '', due_date: '', notes: '' });
  const [paymentForm, setPaymentForm] = useState({ fee_record_id: '', amount: '', payment_date: new Date().toISOString().slice(0,10), payment_mode: 'रोख', receipt_note: '' });
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busForm, setBusForm] = useState({ bus_name: '', registration_no: '', driver_user_id: '', capacity: '10' });
  const [routeForm, setRouteForm] = useState({ route_name: '', details: '', bus_id: '', direction: 'to_school', stops: '' });
  const [studentForm, setStudentForm] = useState({ full_name: '', class_name: '', bus_id: '', parent_name: '', parent_phone: '', parent_pin: '', pickup_stop: '', monthly_fee: '', pickup_latitude: '', pickup_longitude: '', drop_latitude: '', drop_longitude: '' });


  useEffect(() => {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(err => console.warn('Service worker registration failed:', err));
    }
  }, []);

  useEffect(() => {
    localStorage.setItem('7star-language', language);
    const dictionary = [
      ['शाळेची बस व्यवस्थापन प्रणाली','School Bus Management System'],['पालक लॉगिन — मोबाईल नंबर + PIN','Parent Login — Mobile Number + PIN'],['६ अंकी PIN','6-digit PIN'],['PIN सेट करा','Set PIN'],['पालकांचा PIN (६ अंकी)','Parent PIN (6 digits)'],['PIN तयार करा','Create PIN'],['मोबाईल नंबर किंवा PIN चुकीचा आहे.','Incorrect mobile number or PIN.'],
      ['ई-मेल पत्ता','Email address'],['गुप्तशब्द','Password'],['प्रवेश करा','Log in'],['बाहेर पडा','Log out'],
      ['माझी बस','My Bus'],['माझा मार्ग','My Route'],['बसची नेमणूक झालेली नाही','No bus assigned'],['शाळेत जाताना','To School'],['शाळेतून येताना','From School'],['फेरीची दिशा निवडा','Select trip direction'],['या दिशेचा मार्ग उपलब्ध नाही','No route configured for this direction'], 
      ['बस क्रमांक:','Bus number:'],['मार्गाची माहिती उपलब्ध नाही','Route information unavailable'],
      ['विद्यार्थी','Students'],['इयत्ता:','Class:'],['थांबा:','Pickup stop:'],
      ['बस फेरी व्यवस्थापन','Trip Management'],['बस फेरी समाप्त करा','End Trip'],['बस फेरी सुरू करा','Start Trip'],
      ['प्रशासक डॅशबोर्ड','Admin Dashboard'],['आपले स्वागत आहे,','Welcome,'],['एकूण बसेस:','Total buses:'],['मार्ग:','Routes:'],
      ['फी व्यवस्थापन','Fee Management'],['एकूण फी नोंदी:','Fee records:'],['एकूण जमा:','Total collected:'],['एकूण बाकी:','Total outstanding:'],
      ['विद्यार्थ्याचे मासिक फी ठरवा','Set Monthly Student Fee'],['विद्यार्थी निवडा','Select student'],
      ['महिना निवडा','Select month'],['त्या महिन्याची फी (₹)','Monthly fee (₹)'],
      ['फी भरण्याची अंतिम तारीख','Fee due date'],['शेरा (ऐच्छिक)','Notes (optional)'],['फी नोंद जतन करा','Save Fee Record'],
      ['फी जमा करा','Record a Payment'],['विद्यार्थी व महिना','Student and month'],['फी नोंद निवडा','Select fee record'],
      ['जमा रक्कम (₹)','Payment amount (₹)'],['जमा तारीख','Payment date'],['पावती क्रमांक / शेरा','Receipt number / note'],
      ['फी जमा नोंदवा','Save Payment'],['रोख','Cash'],['यूपीआय','UPI'],['बँक हस्तांतरण','Bank transfer'],['धनादेश','Cheque'],
      ['विद्यार्थीनिहाय जमा व बाकी','Student-wise fees and balance'],['एकूण फी:','Total fee:'],['जमा:','Paid:'],['बाकी:','Balance:'],
      ['अंतिम तारीख:','Due date:'],['निश्चित नाही','Not set'],['पालकांना व्हॉट्सॲप स्मरणसंदेश पाठवा','Send WhatsApp Reminder to Parent'],
      ['बस व्यवस्थापन','Bus Management'],['बसचे नाव','Bus name'],['गाडी क्रमांक','Vehicle registration number'],
      ['चालक निवडा','Select driver'],['चालक नंतर निवडा','Assign driver later'],['बसची प्रवासी क्षमता','Bus capacity'],
      ['बस जोडा','Add Bus'],['क्रमांक:','Number:'],['चालक:','Driver:'],['क्षमता:','Capacity:'],
      ['बस मार्ग व्यवस्थापन','Bus Route Management'],['मार्गाचे नाव','Route name'],['मार्गाची माहिती','Route details'],
      ['बस निवडा','Select bus'],['थांब्यांची नावे (स्वल्पविरामाने वेगळी लिहा)','Stop names (comma separated)'],
      ['मार्ग जोडा','Add Route'],['थांबे:','Stops:'],['विद्यार्थी नोंदणी आणि व्यवस्थापन','Student Registration & Management'],
      ['विद्यार्थ्याचे संपूर्ण नाव','Student full name'],['वर्ग (उदा. बालवाडी, एलकेजी, यूकेजी)','Class (e.g. Nursery, LKG, UKG)'],
      ['बस निवडा (अनिवार्य)','Select bus (required)'],['पालकांचे पूर्ण नाव','Parent full name'],['पालकांचा मोबाईल क्रमांक','Parent mobile number'],
      ['विद्यार्थ्याचा बस थांबा','Student pickup stop'],['विद्यार्थी नोंदवा','Add Student'],['पालक:','Parent:'],['मोबाईल:','Mobile:'],
      ['प्रवेश स्थिती:','Admission status:'],['प्रवेश सुरू','Active'],['प्रवेश रद्द','Cancelled'],['प्रवेश रद्द करा','Cancel Admission'],
      ['नोंद कायमची हटवा','Delete Record Permanently'],['पालक विभाग','Parent Portal'],['माझ्या पाल्याची फी',"My Child's Fees"],
      ['महिना:','Month:'],['जमा नोंदी:','Payment history:'],
      ['फीची नोंद अद्याप उपलब्ध नाही.','No fee record available yet.'],
      ['आपल्या खात्याशी विद्यार्थी जोडलेला नाही. कृपया शाळेशी संपर्क साधा.','No student is linked to your account. Please contact the school.'],
      ['वापरकर्त्याची माहिती उपलब्ध नाही.','User profile is unavailable.'],
      ['चालक पुश सूचना','Driver पुश सूचनाs'],['या फोनवर पुश सूचना सुरू करा','Enable पुश सूचनाs on this phone'],['पुश सूचना पुन्हा सुरू करा','Enable पुश सूचनाs again'],['पालकांनी विद्यार्थी आज बसने येणार नसल्याची सूचना दिल्यावर या फोनवर लगेच संदेश मिळेल.','Get an instant alert on this phone when a parent reports that a student will not ride the bus today.'],['विद्यार्थ्यांची उपस्थिती','Student Attendance'],['बसमध्ये चढला','Boarded the bus'],['बसमधून उतरला','Dropped off'],['शाळेकडे बसमध्ये चढला','Boarded the bus to school'],['शाळेत पोहोचला','Reached school'],['शाळेतून बसमध्ये चढला','Boarded the bus from school'],['घरी पोहोचला','Reached home'],['अजून उपस्थिती नोंद नाही.','No attendance recorded yet.'],['फेरी सुरू केल्यानंतर उपस्थिती नोंदवता येईल.','Attendance can be marked after starting a trip.'],
      ['बसचे GPS स्थान','Bus GPS Location'],['GPS सुरू आहे — स्थान अपडेट होत आहे.','GPS is active — location is updating.'],['GPS परवानगी द्या आणि मोबाईलचे Location सुरू ठेवा.','Allow GPS permission and keep phone Location turned on.'],['तुमच्या बसचे थेट स्थान','Your Bus थेट स्थान'],['स्थान अजून उपलब्ध नाही. चालकाने फेरी सुरू केल्यावर दिसेल.','Location is not available yet. It will appear after the driver starts the trip.'],['नकाशावर पाहा','View on Map'],['बस जवळ येत आहे!','Bus is approaching!'],['बस थांब्यापासून सुमारे ','The bus is about '],[' मीटर अंतरावर आहे.',' meters from the stop.'],['कृपया तयार राहा. हा बस जवळ येत असल्याची अंदाजे सूचना आहे.','Please get ready. This is an approximate arrival alert.'],['ठीक आहे','OK'],['शेवटचे अपडेट:','Last update:'],['या बसची फेरी सध्या सुरू नाही.','This bus is not currently on a trip.']
    ];
    const toEnglish = (value) => dictionary.reduce((text, pair) => text.split(pair[0]).join(pair[1]), value);
    const toMarathi = (value) => dictionary.reduce((text, pair) => text.split(pair[1]).join(pair[0]), value);
    const translate = (root) => {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        const next = language === 'en' ? toEnglish(node.nodeValue) : toMarathi(node.nodeValue);
        if (next !== node.nodeValue) node.nodeValue = next;
      }
      root.querySelectorAll('input[placeholder]').forEach((el) => {
        const next = language === 'en' ? toEnglish(el.getAttribute('placeholder')) : toMarathi(el.getAttribute('placeholder'));
        if (next !== el.getAttribute('placeholder')) el.setAttribute('placeholder', next);
      });
    };
    translate(document.getElementById('root'));
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === 'characterData') {
          const next = language === 'en' ? toEnglish(record.target.nodeValue) : toMarathi(record.target.nodeValue);
          if (next !== record.target.nodeValue) record.target.nodeValue = next;
        } else record.addedNodes.forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) {
            const next = language === 'en' ? toEnglish(node.nodeValue) : toMarathi(node.nodeValue);
            if (next !== node.nodeValue) node.nodeValue = next;
          } else if (node.nodeType === Node.ELEMENT_NODE) translate(node);
        });
      });
    });
    observer.observe(document.getElementById('root'), {subtree:true, childList:true, characterData:true});
    return () => observer.disconnect();
  }, [language]);

  useEffect(() => {
    let mounted = true;
    const { data } = supabase.auth.onAuthStateChange((_, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setSessionLoading(false);
    });
    supabase.auth.getSession().then(({ data: sessionData, error: sessionError }) => {
      if (!mounted) return;
      if (!sessionError) setSession(sessionData.session);
      setSessionLoading(false);
    });
    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session) loadData();
    else {
      setProfile(null); setBus(null); setRoute(null); setStudents([]);
      setBuses([]); setRoutes([]); setDrivers([]);
    }
  }, [session]);

  // Keep the admin attendance report current and roll its default date over at midnight.
  useEffect(() => {
    if (profile?.role !== 'admin' || !session?.user?.id) return;
    let lastDate = new Date().toLocaleDateString('en-CA');
    const refreshAttendanceReport = async () => {
      const today = new Date().toLocaleDateString('en-CA');
      if (today !== lastDate) {
        setAttendanceReportDate(current => current === lastDate ? today : current);
        lastDate = today;
      }
      const { data, error: attendanceError } = await supabase.from('sb_attendance')
        .select('*').order('created_at', { ascending: false }).limit(100);
      if (attendanceError || !data) return;
      const tripIds = [...new Set(data.map(x => x.trip_id).filter(Boolean))];
      const { data: tripRows } = tripIds.length
        ? await supabase.from('sb_trips').select('id,direction').in('id', tripIds)
        : { data: [] };
      const directionByTrip = new Map((tripRows || []).map(x => [x.id, x.direction]));
      setAttendanceRecords(data.map(x => ({ ...x, trip_direction: directionByTrip.get(x.trip_id) || null })));
    };
    const timer = window.setInterval(refreshAttendanceReport, 60000);
    return () => window.clearInterval(timer);
  }, [profile?.role, session?.user?.id]);

  // Restore an already-authorized push subscription automatically after every login.
  useEffect(() => {
    if (!session?.user?.id || !['parent', 'driver'].includes(profile?.role)) return;
    let cancelled = false;
    (async () => {
      try {
        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return;
        if (Notification.permission !== 'granted') return;
        const registration = await navigator.serviceWorker.ready;
        let subscription = await registration.pushManager.getSubscription();
        const { data: settings, error: settingsError } = await supabase
          .from('sb_push_settings').select('public_key').eq('id', 1).single();
        if (settingsError || !settings?.public_key || cancelled) return;
        if (!subscription) {
          subscription = await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: base64UrlToUint8Array(settings.public_key)
          });
        }
        if (cancelled) return;
        const { error: saveError } = await supabase.from('sb_push_subscriptions').upsert({
          user_id: session.user.id,
          endpoint: subscription.endpoint,
          subscription: subscription.toJSON(),
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,endpoint' });
        if (!saveError && !cancelled) setPushEnabled(true);
      } catch (restoreError) {
        console.warn('Automatic push restore failed:', restoreError);
      }
    })();
    return () => { cancelled = true; };
  }, [session?.user?.id, profile?.role]);

  useEffect(() => {
    if (profile?.role !== 'driver' || !session?.user?.id) return;
    const refreshId = window.setInterval(() => { loadDriverData(); }, 15000);
    return () => window.clearInterval(refreshId);
  }, [profile?.role, session?.user?.id]);

  useEffect(() => {
    if (profile?.role !== 'driver' || !trip || !bus) return;
    if (!navigator.geolocation) {
      setGpsMessage('या डिव्हाइसमध्ये GPS उपलब्ध नाही.');
      return;
    }
    setGpsMessage('GPS परवानगी द्या आणि मोबाईलचे Location सुरू ठेवा.');
    const watchId = navigator.geolocation.watchPosition(async (position) => {
      if (Date.now() - lastGpsSentAt.current < 8000) return;
      lastGpsSentAt.current = Date.now();
      const { latitude, longitude } = position.coords;
      const { error: locationError } = await supabase.from('sb_bus_locations').upsert({
        bus_id: bus.id, trip_id: trip.id, latitude, longitude,
        recorded_at: new Date().toISOString()
      }, { onConflict: 'bus_id' });
      if (locationError) setGpsMessage('GPS जतन करताना त्रुटी: ' + locationError.message);
      else {
        setGpsMessage('GPS सुरू आहे — स्थान अपडेट होत आहे.');
        const { error: pushError } = await supabase.functions.invoke('notify-bus-arrival', {
          body: { bus_id: bus.id, trip_id: trip.id, latitude, longitude, app_url: window.location.href }
        });
        if (pushError) console.warn('Push notification check failed:', pushError.message);
      }
    }, (geoError) => {
      setGpsMessage('GPS त्रुटी: ' + geoError.message + ' — Location परवानगी तपासा.');
    }, { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    gpsWatchId.current = watchId;
    return () => {
      navigator.geolocation.clearWatch(watchId);
      gpsWatchId.current = null;
    };
  }, [profile?.role, trip?.id, bus?.id]);

  useEffect(() => {
    if (profile?.role !== 'parent' || !parentStudents.length) {
      setLatestLocations([]);
      return;
    }
    let active = true;
    const refreshLocations = async () => {
      const busIds = [...new Set(parentStudents.map(s => s.bus_id).filter(Boolean))];
      if (!busIds.length) { if (active) setLatestLocations([]); return; }
      const { data, error: locationError } = await supabase.from('sb_bus_locations')
        .select('bus_id,trip_id,latitude,longitude,recorded_at')
        .in('bus_id', busIds).order('recorded_at', { ascending: false }).limit(100);
      if (locationError) { if (active) setError(locationError.message); return; }
      const newest = [];
      (data || []).forEach(location => {
        if (!newest.some(item => item.bus_id === location.bus_id)) newest.push(location);
      });
      if (active) setLatestLocations(newest);
    };
    refreshLocations();
    const timer = setInterval(refreshLocations, 10000);
    return () => { active = false; clearInterval(timer); };
  }, [profile?.role, parentStudents]);


  // Parent-side GPS geofence alerts. 500m is an approximate early-warning radius,
  // not a guaranteed five-minute ETA (traffic and speed can change).
  useEffect(() => {
    if (profile?.role !== 'parent' || !parentStudents.length || !latestLocations.length) {
      if (profile?.role !== 'parent') setArrivalAlerts([]);
      return;
    }
    let cancelled = false;
    const checkStopProximity = async () => {
      const tripIds = [...new Set(latestLocations.map(x => x.trip_id).filter(Boolean))];
      if (!tripIds.length) return;
      const { data: trips, error: tripError } = await supabase
        .from('sb_trips').select('id,direction').in('id', tripIds);
      if (tripError || cancelled) return;
      const tripById = new Map((trips || []).map(t => [t.id, t]));
      const distanceMeters = (lat1, lon1, lat2, lon2) => {
        const rad = value => value * Math.PI / 180;
        const dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
        const a = Math.sin(dLat / 2) ** 2 +
          Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) ** 2;
        return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      };
      const freshAlerts = [];
      for (const student of parentStudents) {
        const location = latestLocations.find(item => item.bus_id === student.bus_id);
        if (!location || !location.trip_id) continue;
        const tripInfo = tripById.get(location.trip_id);
        if (!tripInfo?.direction) continue;
        const isReturn = tripInfo.direction === 'from_school';
        const targetLat = isReturn ? student.drop_latitude : student.pickup_latitude;
        const targetLon = isReturn ? student.drop_longitude : student.pickup_longitude;
        if (targetLat == null || targetLon == null) continue;
        const distance = distanceMeters(Number(location.latitude), Number(location.longitude), Number(targetLat), Number(targetLon));
        const key = [location.trip_id, student.id, tripInfo.direction].join(':');
        const sampleTime = new Date(location.recorded_at).getTime();
        const previous = arrivalProgressRef.current.get(key);
        let etaMinutes = null;
        if (previous && Number.isFinite(sampleTime) && sampleTime > previous.time) {
          const elapsedSeconds = (sampleTime - previous.time) / 1000;
          const closingSpeed = (previous.distance - distance) / elapsedSeconds;
          // Only estimate ETA when the bus is demonstrably getting closer.
          if (closingSpeed > 0.8) etaMinutes = distance / closingSpeed / 60;
        }
        if (Number.isFinite(sampleTime)) {
          arrivalProgressRef.current.set(key, { distance, time: sampleTime });
        }
        const withinFiveMinutes = etaMinutes !== null && etaMinutes > 0 && etaMinutes <= 5;
        const veryCloseFallback = distance <= 100;
        if ((withinFiveMinutes || veryCloseFallback) && !notifiedArrivalKeys.current.has(key)) {
          notifiedArrivalKeys.current.add(key);
          freshAlerts.push({
            id: key,
            studentName: student.full_name,
            stopName: isReturn ? 'ड्रॉप ठिकाण' : (student.pickup_stop || 'पिकअप ठिकाण'),
            distance: Math.max(0, Math.round(distance)),
            etaMinutes: withinFiveMinutes ? Math.max(1, Math.ceil(etaMinutes)) : null,
            direction: tripInfo.direction
          });
        }
      }
      if (!cancelled && freshAlerts.length) {
        setArrivalAlerts(current => [...freshAlerts, ...current].slice(0, 5));
      }
    };
    checkStopProximity();
    return () => { cancelled = true; };
  }, [profile?.role, parentStudents, latestLocations]);

  async function enablePushNotifications() {
    setError(''); setNotice('');
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
      return setError('या ब्राउझरमध्ये पुश सूचना उपलब्ध नाही. Android Chrome वापरा.');
    }
    if (Notification.permission === 'denied') {
      return setError('ब्राउझरमध्ये या साइटच्या Notifications परवानगीला Block केले आहे. Site Settings मध्ये Allow करा.');
    }
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') return setError('सूचना परवानगी मिळाली नाही. ब्राउझरच्या सेटिंग्ज मध्ये Allow करा.');
      const { data: settings, error: settingsError } = await supabase
        .from('sb_push_settings').select('public_key').eq('id', 1).single();
      if (settingsError || !settings?.public_key) return setError('शाळेच्या Admin ने आधी पुश सूचना सेटअप करणे आवश्यक आहे.');
      const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
      await navigator.serviceWorker.ready;
      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(settings.public_key)
        });
      }
      const { error: saveError } = await supabase.from('sb_push_subscriptions').upsert({
        user_id: session.user.id,
        endpoint: subscription.endpoint,
        subscription: subscription.toJSON(),
        updated_at: new Date().toISOString()
      }, { onConflict: 'user_id,endpoint' });
      if (saveError) throw saveError;
      setPushEnabled(true);
      setNotice('या फोनवर बसच्या पुश सूचनाs सुरू झाल्या. ॲप बंद असतानाही सूचना येऊ शकते.');
    } catch (pushError) {
      console.error('Push subscription error:', pushError);
      const detail = pushError?.message || pushError?.name || 'अज्ञात त्रुटी';
      setError('पुश सूचना सुरू झाली नाही: ' + detail + '. ब्राउझरची परवानगी आणि इंटरनेट तपासा.');
    }
  }

  async function setupPushNotifications() {
    setError(''); setNotice(''); setPushSetupBusy(true);
    const { data, error: setupError } = await supabase.functions.invoke('setup-push-keys', { body: {} });
    setPushSetupBusy(false);
    if (setupError || !data?.configured) return setError('Push सेटअप पूर्ण झाले नाही. पुन्हा प्रयत्न करा.');
    setPushSetupDone(true);
    setNotice(data.created
      ? 'पुश सूचना सर्व्हर सुरक्षितपणे तयार झाला. आता पालकांनी त्यांच्या फोनवर Push सुरू करावे.'
      : 'पुश सूचना सर्व्हर आधीपासून तयार आहे.');
  }

  async function loadData() {
    setError('');
    const { data: p, error: pe } = await supabase.from('sb_profiles')
      .select('*').eq('user_id', session.user.id).maybeSingle();
    if (pe) return setError(pe.message);
    setProfile(p);
    if (p?.role === 'admin') await loadAdminData();
    if (p?.role === 'driver') await loadDriverData();
    if (p?.role === 'parent') await loadParentData();
  }

  async function loadAdminData() {
    const [b, r, s, d, fr, fp, at, abs, ns] = await Promise.all([
      supabase.from('sb_buses').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_routes').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_students').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_profiles').select('user_id,full_name,phone').eq('role', 'driver'),
      supabase.from('sb_fee_records').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_fee_payments').select('*').order('payment_date', { ascending: false }),
      supabase.from('sb_attendance').select('*').order('created_at', { ascending: false }).limit(100),
      supabase.from('sb_student_absences').select('*').gte('absence_date', new Date().toLocaleDateString('en-CA')).order('absence_date').limit(100),
      supabase.from('sb_school_notices').select('*').order('created_at', { ascending: false }).limit(100)
    ]);
    // Keep each successfully loaded section visible even if an unrelated table fails.
    if (!b.error) setBuses(b.data || []);
    if (!r.error) setRoutes(r.data || []);
    if (!s.error) setStudents(s.data || []);
    if (!d.error) setDrivers(d.data || []);
    if (!fr.error) setFeeRecords(fr.data || []);
    if (!fp.error) setFeePayments(fp.data || []);
    if (!at.error) {
      const tripIds = [...new Set((at.data || []).map(x => x.trip_id).filter(Boolean))];
      const { data: tripRows } = tripIds.length ? await supabase.from('sb_trips').select('id,direction').in('id', tripIds) : { data: [] };
      const directionByTrip = new Map((tripRows || []).map(x => [x.id, x.direction]));
      setAttendanceRecords((at.data || []).map(x => ({...x, trip_direction: directionByTrip.get(x.trip_id) || null})));
    }
    if (!abs.error) setAdminAbsences(abs.data || []);
    if (!ns.error) setSchoolNotices(ns.data || []);
    const failed = [b,r,s,d,fr,fp,at,abs,ns].filter(x => x.error).map(x => x.error.message);
    if (failed.length) setError('काही माहिती लोड झाली नाही: ' + [...new Set(failed)].join(' | '));
    else setError('');
  }

  async function loadDriverData() {
    const { data: b, error: be } = await supabase.from('sb_buses').select('*')
      .eq('driver_user_id', session.user.id).maybeSingle();
    if (be) return setError(be.message);
    setBus(b);
    if (!b) { setRoute(null); setBusRoutes([]); setStudents([]); setDriverAbsences([]); setTrip(null); setSchoolNotices([]); return; }
    const [r, s, t] = await Promise.all([
      supabase.from('sb_routes').select('*').eq('bus_id', b.id),
      supabase.from('sb_students').select('*').eq('bus_id', b.id).eq('active', true),
      supabase.from('sb_trips').select('*').eq('bus_id', b.id)
        .eq('driver_user_id', session.user.id).is('ended_at', null).limit(1)
    ]);
    const { data: notices, error: noticeError } = await supabase.from('sb_school_notices').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(50);
    if (!noticeError) setSchoolNotices(notices || []);
    const problem = r.error || s.error || t.error;
    if (problem) return setError(problem.message);
    const today = new Date().toLocaleDateString('en-CA');
    const studentIds = (s.data || []).map(x => x.id);
    const { data: absences, error: absenceError } = studentIds.length
      ? await supabase.from('sb_student_absences').select('*').in('student_id', studentIds).eq('absence_date', today).eq('is_cancelled', false)
      : { data: [], error: null };
    if (absenceError) return setError(absenceError.message);
    const absentIds = new Set((absences || []).map(x => x.student_id));
    setDriverAbsences((s.data || []).filter(x => absentIds.has(x.id)));
    setBusRoutes(r.data || []); setRoute((r.data || []).find(x => x.direction === (t.data?.[0]?.direction || 'to_school')) || null); setRouteDirection(t.data?.[0]?.direction || 'to_school'); setStudents((s.data || []).filter(x => !absentIds.has(x.id))); setTrip(t.data?.[0] || null);
    if (t.data?.[0]) {
      const today = new Date().toLocaleDateString('en-CA');
      const { data: marks, error: markError } = await supabase.from('sb_attendance').select('*').eq('trip_id', t.data[0].id).eq('attendance_date', today);
      if (markError) setError(markError.message); else setAttendanceRecords((marks || []).map(x => ({...x, trip_direction: t.data[0].direction})));
    } else setAttendanceRecords([]);
  }

  async function loadParentData() {
    const { data: ownStudents, error: studentError } = await supabase.from('sb_students')
      .select('*').eq('parent_user_id', session.user.id);
    if (studentError) return setError(studentError.message);
    setParentStudents(ownStudents || []);
    const ids = (ownStudents || []).map(s => s.id);
    const busIds = [...new Set((ownStudents || []).map(s => s.bus_id).filter(Boolean))];
    const [noticeResult, parentRoutesResult] = await Promise.all([
      supabase.from('sb_school_notices').select('*').eq('is_active', true).order('created_at', { ascending: false }).limit(50),
      busIds.length ? supabase.from('sb_routes').select('*').in('bus_id', busIds) : Promise.resolve({data:[],error:null})
    ]);
    if (!noticeResult.error) setSchoolNotices(noticeResult.data || []);
    if (!parentRoutesResult.error) setRoutes(parentRoutesResult.data || []);
    if (!ids.length) { setFeeRecords([]); setFeePayments([]); setAttendanceRecords([]); setBuses([]); setParentAbsences([]); return; }
    const { data: absences, error: absenceError } = await supabase.from('sb_student_absences').select('*').in('student_id', ids).order('absence_date', { ascending: false }).limit(60);
    if (absenceError) return setError(absenceError.message);
    setParentAbsences(absences || []);
    const [busResult, attendanceResult] = await Promise.all([
      busIds.length ? supabase.from('sb_buses').select('*').in('id', busIds) : Promise.resolve({data:[],error:null}),
      supabase.from('sb_attendance').select('*').in('student_id', ids).order('attendance_date', {ascending:false}).limit(100)
    ]);
    if (busResult.error) return setError(busResult.error.message);
    if (attendanceResult.error) return setError(attendanceResult.error.message);
    const parentTripIds = [...new Set((attendanceResult.data || []).map(x => x.trip_id).filter(Boolean))];
    const { data: parentTrips, error: parentTripsError } = parentTripIds.length ? await supabase.from('sb_trips').select('id,direction').in('id', parentTripIds) : { data: [], error: null };
    if (parentTripsError) return setError(parentTripsError.message);
    const parentDirectionByTrip = new Map((parentTrips || []).map(x => [x.id, x.direction]));
    setBuses(busResult.data || []); setAttendanceRecords((attendanceResult.data || []).map(x => ({...x, trip_direction: parentDirectionByTrip.get(x.trip_id) || null})));
    const { data: fr, error: feeError } = await supabase.from('sb_fee_records')
      .select('*').in('student_id', ids).order('created_at', { ascending: false });
    if (feeError) return setError(feeError.message);
    setFeeRecords(fr || []);
    const feeIds = (fr || []).map(x => x.id);
    if (!feeIds.length) { setFeePayments([]); return; }
    const { data: fp, error: payError } = await supabase.from('sb_fee_payments')
      .select('*').in('fee_record_id', feeIds).order('payment_date', { ascending: false });
    if (payError) return setError(payError.message);
    setFeePayments(fp || []);
  }

  function paidForFee(feeId) {
    return feePayments.filter(p => p.fee_record_id === feeId)
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
  }

  function balanceForFee(fee) {
    return Math.max(0, Number(fee.total_fee || 0) - paidForFee(fee.id));
  }

  async function saveFee(e) {
    e.preventDefault(); setError(''); setNotice('');
    const { error: saveError } = await supabase.from('sb_fee_records').upsert({
      student_id: feeForm.student_id, academic_year: feeForm.academic_year.trim(),
      total_fee: Number(feeForm.total_fee), due_date: feeForm.due_date || null,
      notes: feeForm.notes.trim(), updated_at: new Date().toISOString()
    }, { onConflict: 'student_id,academic_year' });
    if (saveError) return setError(saveError.message);
    setFeeForm({ student_id: '', academic_year: new Date().toISOString().slice(0,7), total_fee: '', due_date: '', notes: '' });
    setNotice('फीची नोंद जतन झाली.'); await loadAdminData();
  }

  async function addPayment(e) {
    e.preventDefault(); setError(''); setNotice('');
    const fee = feeRecords.find(x => x.id === paymentForm.fee_record_id);
    if (!fee) return setError('कृपया विद्यार्थ्याची फी नोंद निवडा.');
    if (Number(paymentForm.amount) <= 0) return setError('जमा रक्कम शून्यापेक्षा जास्त असावी.');
    if (Number(paymentForm.amount) > balanceForFee(fee)) return setError('जमा रक्कम बाकी शुल्कापेक्षा जास्त असू शकत नाही.');
    const { error: saveError } = await supabase.from('sb_fee_payments').insert({
      fee_record_id: paymentForm.fee_record_id, amount: Number(paymentForm.amount),
      payment_date: paymentForm.payment_date, payment_mode: paymentForm.payment_mode,
      receipt_note: paymentForm.receipt_note.trim()
    });
    if (saveError) return setError(saveError.message);
    setPaymentForm({ fee_record_id: '', amount: '', payment_date: new Date().toISOString().slice(0,10), payment_mode: 'रोख', receipt_note: '' });
    setNotice('फी जमा झाल्याची नोंद केली.'); await loadAdminData();
  }

  function printFeeReceipt(payment, fee, student) {
    if (!payment || !fee || !student) return setError('पावतीसाठी आवश्यक माहिती उपलब्ध नाही.');
    const receiptNo = String(payment.id || '').replace(/-/g, '').slice(-8).toUpperCase();
    const paid = Number(payment.amount || 0);
    const totalPaid = paidForFee(fee.id);
    const balance = Math.max(0, Number(fee.total_fee || 0) - totalPaid);
    const w = window.open('', '_blank', 'width=760,height=850');
    if (!w) return setError('पावती उघडण्यासाठी Pop-up परवानगी द्या.');
    const esc = (v) => String(v ?? '—').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
    w.document.write(`<!doctype html><html lang="mr"><head><meta charset="utf-8"><title>7 Star Preschool Bus Fee Pavati - ${receiptNo}</title>
      <style>body{font-family:Arial,'Noto Sans Devanagari',sans-serif;padding:32px;color:#172033}.receipt{max-width:680px;margin:auto;border:2px solid #263b67;border-radius:14px;padding:28px}.head{text-align:center;border-bottom:1px solid #ccd3df;padding-bottom:18px}.head h1{margin:0;color:#263b67}.muted{color:#64748b}.row{display:flex;justify-content:space-between;gap:16px;padding:11px 0;border-bottom:1px solid #e5e7eb}.amount{font-size:26px;font-weight:bold;color:#166534}.foot{margin-top:28px;display:flex;justify-content:space-between}.actions{text-align:center;margin:20px}.actions button{padding:10px 22px;margin:4px}@media print{.actions{display:none}body{padding:0}.receipt{border:1px solid #333}}</style></head><body>
      <div class="receipt"><div class="head"><h1>⭐ 7 STAR PRESCHOOL BUS</h1><p>BUS FEE PAVATI | फी भरल्याची अधिकृत पावती</p></div>
      <div class="row"><span>पावती क्रमांक</span><b>${esc(receiptNo)}</b></div>
      <div class="row"><span>विद्यार्थ्याचे नाव</span><b>${esc(student.full_name)}</b></div>
      <div class="row"><span>वर्ग</span><b>${esc(student.class_name)}</b></div>
      <div class="row"><span>महिना</span><b>${esc(fee.academic_year)}</b></div>
      <div class="row"><span>फी जमा तारीख</span><b>${esc(payment.payment_date)}</b></div>
      <div class="row"><span>पेमेंटची पद्धत</span><b>${esc(payment.payment_mode)}</b></div>
      <div class="row"><span>एकूण मासिक फी</span><b>₹${Number(fee.total_fee || 0).toLocaleString('en-IN')}</b></div>
      <div class="row"><span>या पावतीतील जमा रक्कम</span><b class="amount">₹${paid.toLocaleString('en-IN')}</b></div>
      <div class="row"><span>एकूण जमा</span><b>₹${totalPaid.toLocaleString('en-IN')}</b></div>
      <div class="row"><span>बाकी रक्कम</span><b>₹${balance.toLocaleString('en-IN')}</b></div>
      <div class="row"><span>शेरा</span><b>${esc(payment.receipt_note)}</b></div>
      <div class="foot"><span>पालकांची सही: __________</span><span>अधिकृत सही: __________</span></div>
      <p class="muted" style="text-align:center;margin-top:28px">ही संगणकीय पावती आहे. 7 Star Preschool Bus</p></div>
      <div class="actions"><button onclick="window.print()">प्रिंट / PDF जतन करा</button><button onclick="window.close()">बंद करा</button></div>
      </body></html>`);
    w.document.close();
  }

  function sendFeeReminder(student, fee) {
    const balance = balanceForFee(fee);
    let phone = (student.parent_phone || '').replace(/\D/g, '');
    if (phone.length === 10) phone = '91' + phone;
    if (!phone) return setError('या पालकांचा मोबाईल क्रमांक उपलब्ध नाही.');
    const message = `नमस्कार ${student.parent_name || 'पालक'}, ${student.full_name} यांची ${fee.academic_year} महिन्याची फी बाकी आहे. एकूण फी: ₹${Number(fee.total_fee).toLocaleString('en-IN')}, जमा: ₹${paidForFee(fee.id).toLocaleString('en-IN')}, बाकी: ₹${balance.toLocaleString('en-IN')}. कृपया फी जमा करावी. - ७ स्टार प्रीस्कूल`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(message)}`, '_blank', 'noopener,noreferrer');
  }

  async function login(e) {
    e.preventDefault(); setError('');
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) setError(loginError.message);
  }

  function formatParentPhone(value) {
    const digits = value.replace(/\D/g, '');
    const ten = digits.length > 10 ? digits.slice(-10) : digits;
    return ten.length === 10 ? ten : '';
  }

  async function loginParentWithPin(e) {
    e.preventDefault();
    if (pinBusy) return;
    setError(''); setNotice('');
    const phone = formatParentPhone(parentPhone);
    const pin = parentPin.trim();
    if (!phone) return setError('कृपया योग्य १० अंकी मोबाईल नंबर टाका.');
    if (!/^\d{6}$/.test(pin)) return setError('६ अंकी PIN योग्य टाका.');
    setPinBusy(true);
    try {
      // Clear any stale anonymous session before creating the session for this PIN login.
      const { error: signOutError } = await supabase.auth.signOut();
      if (signOutError) throw signOutError;
      const { data, error: authError } = await supabase.auth.signInAnonymously();
      if (authError || !data?.session?.user?.id) {
        throw new Error('PIN लॉगिन सुरू झाले नाही. Supabase मध्ये Anonymous Sign-ins सुरू करणे आवश्यक आहे.');
      }
      // Ensure the RPC and the app use exactly the same newly-created user session.
      const { data: currentSessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError || currentSessionData?.session?.user?.id !== data.session.user.id) {
        throw new Error('सुरक्षित लॉगिन सत्र जुळले नाही. कृपया पुन्हा प्रयत्न करा.');
      }
      const { data: linkedCount, error: pinError } = await supabase.rpc('sb_parent_pin_login', { p_phone: phone, p_pin: pin });
      if (pinError || Number(linkedCount) <= 0) {
        await supabase.auth.signOut();
        throw new Error(pinError?.message || 'या मोबाईल नंबरशी सक्रिय विद्यार्थी जोडलेला आढळला नाही. शाळेशी संपर्क साधा.');
      }
      const { data: linkedStudents, error: verifyError } = await supabase
        .from('sb_students').select('id').eq('parent_user_id', data.session.user.id);
      if (verifyError || !linkedStudents?.length) {
        await supabase.auth.signOut();
        throw new Error(verifyError?.message || 'पालक खाते तयार झाले, पण विद्यार्थी जोडणी तपासता आली नाही. पुन्हा लॉगिन करा.');
      }
      setSession({ ...data.session });
      setParentPin('');
      setNotice('पालक लॉगिन यशस्वी झाले.');
    } catch (err) {
      await supabase.auth.signOut();
      setError(err?.message || 'पालक लॉगिन करताना त्रुटी आली. कृपया पुन्हा प्रयत्न करा.');
    } finally {
      setPinBusy(false);
    }
  }

  async function setParentPinForStudent(student) {
    const pin = (pinInputs[student.id] || '').trim();
    if (!/^\d{6}$/.test(pin)) return setError('कृपया ६ अंकी PIN टाका.');
    const { error: pinError } = await supabase.rpc('sb_set_parent_pin', { p_phone: student.parent_phone, p_pin: pin });
    if (pinError) return setError(pinError.message);
    setPinInputs(current => ({ ...current, [student.id]: '' }));
    setNotice(student.full_name + ' यांच्या पालकांचा PIN सेट झाला.');
  }

  async function publishSchoolNotice(e) {
    e.preventDefault();
    if (noticeBusy) return;
    const title = noticeForm.title.trim();
    if (!title) return setError('कृपया सूचनेचे शीर्षक लिहा.');
    if (noticeForm.target_type === 'bus' && !noticeForm.target_bus_id) return setError('कृपया बस निवडा.');
    if (noticeForm.target_type === 'route' && !noticeForm.target_route_id) return setError('कृपया मार्ग निवडा.');
    setNoticeBusy(true); setError(''); setNotice('');
    const expiresAt = noticeForm.expires_hours === '0' ? null : new Date(Date.now() + Number(noticeForm.expires_hours) * 3600000).toISOString();
    const { data: savedNotice, error: saveError } = await supabase.from('sb_school_notices').insert({
      notice_type: noticeForm.notice_type, title, message: noticeForm.message.trim(),
      delay_minutes: noticeForm.notice_type === 'bus_delay' ? Number(noticeForm.delay_minutes || 0) || null : null,
      target_type: noticeForm.target_type,
      target_bus_id: noticeForm.target_type === 'bus' ? noticeForm.target_bus_id : null,
      target_route_id: noticeForm.target_type === 'route' ? noticeForm.target_route_id : null,
      expires_at: expiresAt, created_by: session.user.id
    }).select('id').single();
    if (saveError) { setNoticeBusy(false); return setError('सूचना जतन झाली नाही: ' + saveError.message); }
    const { data: pushResult, error: pushError } = await supabase.functions.invoke('notify-school-notice', { body: { notice_id: savedNotice.id } });
    setNoticeBusy(false);
    if (pushError) setNotice('सूचना डॅशबोर्डवर प्रसिद्ध झाली; पण Push पाठवताना त्रुटी आली. पालकांनी फोनवर Push सुरू केले आहे का ते तपासा.');
    else if (Number(pushResult?.sent || 0) > 0) setNotice('सूचना डॅशबोर्डवर प्रसिद्ध झाली आणि ' + pushResult.sent + ' फोनवर पुश सूचना पाठवली.');
    else setNotice('सूचना डॅशबोर्डवर प्रसिद्ध झाली. सध्या निवडलेल्या पालकांचे Push सुरू असलेले फोन उपलब्ध नाहीत.');
    setNoticeForm({ notice_type: 'bus_delay', title: '', message: '', delay_minutes: '20', target_type: 'all', target_bus_id: '', target_route_id: '', expires_hours: '24' });
    await loadAdminData();
  }

  async function deactivateSchoolNotice(id) {
    const { error: updateError } = await supabase.from('sb_school_notices').update({ is_active: false }).eq('id', id);
    if (updateError) return setError(updateError.message);
    setSchoolNotices(current => current.map(item => item.id === id ? {...item,is_active:false} : item));
    setNotice('सूचना बंद केली.');
  }

  async function saveStudentAbsence(e) {
    e.preventDefault();
    if (absenceBusy) return;
    if (!absenceStudentId) return setError('कृपया विद्यार्थी निवडा.');
    if (!absenceDate) return setError('कृपया तारीख निवडा.');
    setAbsenceBusy(true); setError(''); setNotice('');
    const reasonText = absenceReason.trim();
    const { error: saveError } = await supabase.from('sb_student_absences').upsert({
      student_id: absenceStudentId, parent_user_id: session.user.id,
      absence_date: absenceDate, reason: reasonText || null, is_cancelled: false
    }, { onConflict: 'student_id,absence_date' });
    setAbsenceBusy(false);
    if (saveError) return setError(saveError.message);
    const { data: pushResult, error: pushError } = await supabase.functions.invoke('notify-student-absence', {
      body: { student_id: absenceStudentId, absence_date: absenceDate, reason: reasonText }
    });
    if (pushError) {
      setNotice('अनुपस्थितीची सूचना जतन झाली; पण चालकला Push पाठवता आली नाही. चालकने स्वतःच्या फोनवर Push सुरू करावे.');
    } else if (Number(pushResult?.sent || 0) > 0) {
      setNotice('अनुपस्थितीची सूचना जतन झाली आणि चालकला पुश सूचना पाठवली.');
    } else {
      setNotice('अनुपस्थितीची सूचना जतन झाली. चालकने स्वतःच्या फोनवर पुश सूचना सुरू करणे आवश्यक आहे.');
    }
    setAbsenceReason('');
    await loadParentData();
  }

  async function cancelStudentAbsence(id) {
    const { error: cancelError } = await supabase.from('sb_student_absences').update({ is_cancelled: true }).eq('id', id);
    if (cancelError) return setError(cancelError.message);
    setNotice('अनुपस्थितीची सूचना रद्द केली.');
    await loadParentData();
  }

  async function startTrip() {
    const selectedRoute = busRoutes.find(r => r.direction === routeDirection);
    if (!selectedRoute) return setError('या दिशेसाठी आधी मार्ग सेट करा.');
    const { data, error: tripError } = await supabase.from('sb_trips').insert({
      bus_id: bus.id, driver_user_id: session.user.id, route_id: selectedRoute.id,
      direction: routeDirection, started_at: new Date().toISOString(), status: 'started'
    }).select().single();
    if (tripError) setError(tripError.message); else { setTrip(data); setRoute(selectedRoute); }
  }

  async function markAttendance(student, status) {
    if (!trip) return setError('आधी बस फेरी सुरू करा.');
    const today = new Date().toLocaleDateString('en-CA');
    const { error: markError } = await supabase.from('sb_attendance').upsert({
      student_id: student.id, trip_id: trip.id, attendance_date: today,
      status, marked_by: session.user.id
    }, { onConflict: 'student_id,trip_id,attendance_date,status', ignoreDuplicates: true });
    if (markError) return setError(markError.message);
    const { data: marks, error: readError } = await supabase.from('sb_attendance').select('*').eq('trip_id', trip.id).eq('attendance_date', today);
    if (readError) return setError(readError.message);
    setAttendanceRecords((marks || []).map(x => ({...x, trip_direction: trip.direction})));

    const isArrival = status === 'शाळेत पोहोचला' || status === 'घरी पोहोचला';
    if (isArrival) {
      const { data: pushResult, error: pushError } = await supabase.functions.invoke('notify-attendance-status', {
        body: { student_id: student.id, trip_id: trip.id, attendance_status: status, attendance_date: today }
      });
      if (pushError) {
        setNotice(`${student.full_name} — ${status} नोंद झाली; पण पालकांना Push पाठवता आली नाही.`);
        return;
      }
      if (Number(pushResult?.sent || 0) > 0) {
        setNotice(`${student.full_name} — ${status} नोंद झाली आणि पालकांना सूचना पाठवली.`);
      } else {
        setNotice(`${student.full_name} — ${status} नोंद झाली. पालकांच्या फोनवर Push सुरू आहे का तपासा.`);
      }
      return;
    }
    setNotice(`${student.full_name} — ${status} नोंदवले.`);
  }

  async function endTrip() {
    const { error: tripError } = await supabase.from('sb_trips')
      .update({ ended_at: new Date().toISOString(), status: 'completed' }).eq('id', trip.id);
    if (tripError) setError(tripError.message); else setTrip(null);
  }

  async function addBus(e) {
    e.preventDefault(); setError(''); setNotice('');
    const registrationNo = busForm.registration_no.trim().toUpperCase();
    if (!registrationNo) return setError('कृपया गाडी क्रमांक टाका.');
    const { data: existing, error: checkError } = await supabase.from('sb_buses')
      .select('id,bus_name,registration_no').eq('registration_no', registrationNo).limit(1);
    if (checkError) return setError('बस नोंदी तपासता आल्या नाहीत: ' + checkError.message);
    if (existing?.length) return setError('हा गाडी क्रमांक आधीपासून नोंदलेला आहे (' + existing[0].bus_name + '). नवीन बस जोडण्याऐवजी विद्यमान बसची नोंद वापरा.');
    const driver = drivers.find(x => x.user_id === busForm.driver_user_id);
    const { error: saveError } = await supabase.from('sb_buses').insert({
      bus_name: busForm.bus_name.trim(), registration_no: registrationNo,
      driver_user_id: busForm.driver_user_id || null, driver_name: driver?.full_name || null,
      driver_phone: driver?.phone || null, capacity: Number(busForm.capacity) || null
    });
    if (saveError) {
      if (saveError.code === '23505') return setError('हा गाडी क्रमांक आधीपासून वापरात आहे. बस यादी रिफ्रेश करून विद्यमान नोंद तपासा.');
      return setError(saveError.message);
    }
    setBusForm({ bus_name: '', registration_no: '', driver_user_id: '', capacity: '10' });
    await loadAdminData();
    setNotice('बस यशस्वीपणे जोडली.');
  }

  async function addRoute(e) {
    e.preventDefault(); setError(''); setNotice('');
    const stops = routeForm.stops.split(',').map(x => x.trim()).filter(Boolean);
    const { error: saveError } = await supabase.from('sb_routes').insert({
      route_name: routeForm.route_name.trim(), details: routeForm.details.trim(),
      bus_id: routeForm.bus_id || null, direction: routeForm.direction, stops
    });
    if (saveError) return setError(saveError.code === '23505' ? 'या बससाठी या दिशेचा मार्ग आधीच आहे. विद्यमान मार्ग तपासा.' : saveError.message);
    setRouteForm({ route_name: '', details: '', bus_id: '', direction: 'to_school', stops: '' });
    setNotice('मार्ग यशस्वीपणे जोडला.'); await loadAdminData();
  }

  // Admin self-service editing and deletion for records entered in the dashboard.
  async function editStudentRecord(s) {
    const full_name = window.prompt('विद्यार्थ्याचे नाव', s.full_name || ''); if (full_name === null) return;
    const class_name = window.prompt('वर्ग', s.class_name || ''); if (class_name === null) return;
    const parent_name = window.prompt('पालकांचे नाव', s.parent_name || ''); if (parent_name === null) return;
    const pickup_stop = window.prompt('बस थांबा', s.pickup_stop || ''); if (pickup_stop === null) return;
    const monthly = window.prompt('मासिक फी (₹)', String(s.monthly_fee ?? 0)); if (monthly === null) return;
    const bus_id = window.prompt('बसचे नाव निवडा — उपलब्ध बस: ' + buses.map(b => b.bus_name + ' [' + b.id + ']').join(' | ') + '\nसध्याचा बस ID: ' + (s.bus_id || ''), s.bus_id || '');
    if (bus_id === null) return;
    const chosenBus = buses.find(b => b.id === bus_id.trim());
    if (bus_id.trim() && !chosenBus) return setError('दिलेला बस ID यादीत सापडला नाही.');
    const fee = Number(monthly); if (!Number.isFinite(fee) || fee < 0) return setError('मासिक फी योग्य टाका.');
    const { error: e } = await supabase.from('sb_students').update({full_name:full_name.trim(),class_name:class_name.trim(),parent_name:parent_name.trim(),pickup_stop:pickup_stop.trim(),monthly_fee:fee,bus_id:bus_id.trim() || null}).eq('id',s.id);
    if (e) return setError(e.message);
    setNotice('विद्यार्थ्याची माहिती अपडेट झाली. पालकांचा मोबाईल/PIN बदलण्यासाठी स्वतंत्र सुरक्षित प्रक्रिया आवश्यक आहे.');
    await loadAdminData();
  }

  async function editBusRecord(b) {
    const bus_name=window.prompt('बसचे नाव',b.bus_name||''); if(bus_name===null)return;
    const registration_no=window.prompt('गाडी क्रमांक',b.registration_no||''); if(registration_no===null)return;
    const capacity=window.prompt('बसची क्षमता',String(b.capacity||'')); if(capacity===null)return;
    const driver_user_id=window.prompt('चालक User ID (रिकामे ठेवल्यास चालक नेमणूक रद्द)\nउपलब्ध: '+drivers.map(d=>d.full_name+' ['+d.user_id+']').join(' | '),b.driver_user_id||''); if(driver_user_id===null)return;
    const driver=drivers.find(d=>d.user_id===driver_user_id.trim());
    if(driver_user_id.trim()&&!driver)return setError('दिलेला चालक उपलब्ध नाही.');
    const {error:e}=await supabase.from('sb_buses').update({bus_name:bus_name.trim(),registration_no:registration_no.trim().toUpperCase(),capacity:Number(capacity)||null,driver_user_id:driver?.user_id||null,driver_name:driver?.full_name||null,driver_phone:driver?.phone||null}).eq('id',b.id);
    if(e)return setError(e.message); setNotice('बस माहिती अपडेट झाली.'); await loadAdminData();
  }
  async function deleteBusRecord(b) {
    if(!window.confirm(b.bus_name+' ही बस कायमची हटवायची? या बसशी संबंधित ट्रिप/स्थान हटतील आणि विद्यार्थ्यांची बस नेमणूक रिकामी होईल.'))return;
    const {error:e}=await supabase.from('sb_buses').delete().eq('id',b.id);
    if(e)return setError(e.message); setNotice('बस हटवली.'); await loadAdminData();
  }
  async function editRouteRecord(r) {
    const route_name=window.prompt('मार्गाचे नाव',r.route_name||''); if(route_name===null)return;
    const details=window.prompt('मार्गाची माहिती',r.details||''); if(details===null)return;
    const stops=window.prompt('थांबे (स्वल्पविरामाने वेगळे)',(r.stops||[]).map(x=>typeof x==='string'?x:x.name||x.stop).join(', ')); if(stops===null)return;
    const bus_id=window.prompt('बस ID (रिकामे = बस नाही)\nउपलब्ध: '+buses.map(b=>b.bus_name+' ['+b.id+']').join(' | '),r.bus_id||''); if(bus_id===null)return;
    if(bus_id.trim()&&!buses.some(b=>b.id===bus_id.trim()))return setError('दिलेली बस सापडली नाही.');
    const direction=window.prompt('दिशा: to_school किंवा from_school',r.direction||'to_school'); if(direction===null)return;
    if(!['to_school','from_school'].includes(direction.trim()))return setError('दिशा to_school किंवा from_school असावी.');
    const {error:e}=await supabase.from('sb_routes').update({route_name:route_name.trim(),details:details.trim(),stops:stops.split(',').map(x=>x.trim()).filter(Boolean),bus_id:bus_id.trim()||null,direction:direction.trim()}).eq('id',r.id);
    if(e)return setError(e.message); setNotice('मार्ग अपडेट झाला.'); await loadAdminData();
  }
  async function deleteRouteRecord(r) {
    if(!window.confirm(r.route_name+' हा मार्ग कायमचा हटवायचा?'))return;
    const {error:e}=await supabase.from('sb_routes').delete().eq('id',r.id);
    if(e)return setError(e.message); setNotice('मार्ग हटवला.'); await loadAdminData();
  }
  async function editFeeRecord(f) {
    const total=window.prompt('एकूण फी (₹)',String(f.total_fee)); if(total===null)return;
    const due=window.prompt('अंतिम तारीख (YYYY-MM-DD; रिकामी चालेल)',f.due_date||''); if(due===null)return;
    const notes=window.prompt('शेरा',f.notes||''); if(notes===null)return;
    const amount=Number(total); if(!Number.isFinite(amount)||amount<0)return setError('फी योग्य टाका.');
    const {error:e}=await supabase.from('sb_fee_records').update({total_fee:amount,due_date:due.trim()||null,notes:notes.trim(),updated_at:new Date().toISOString()}).eq('id',f.id);
    if(e)return setError(e.message); setNotice('फी नोंद अपडेट झाली.'); await loadAdminData();
  }
  async function deleteFeeRecord(f) {
    if(!window.confirm('ही फी नोंद आणि तिच्या सर्व पेमेंट नोंदी कायमच्या हटवायच्या?'))return;
    const {error:e}=await supabase.from('sb_fee_records').delete().eq('id',f.id);
    if(e)return setError(e.message); setNotice('फी नोंद हटवली.'); await loadAdminData();
  }
  async function editPaymentRecord(p) {
    const amount=window.prompt('जमा रक्कम (₹)',String(p.amount)); if(amount===null)return;
    const date=window.prompt('जमा तारीख (YYYY-MM-DD)',p.payment_date||''); if(date===null)return;
    const mode=window.prompt('पेमेंट प्रकार',p.payment_mode||'रोख'); if(mode===null)return;
    const note=window.prompt('पावती क्रमांक / शेरा',p.receipt_note||''); if(note===null)return;
    const value=Number(amount); if(!Number.isFinite(value)||value<=0)return setError('जमा रक्कम योग्य टाका.');
    const {error:e}=await supabase.from('sb_fee_payments').update({amount:value,payment_date:date,payment_mode:mode.trim(),receipt_note:note.trim()}).eq('id',p.id);
    if(e)return setError(e.message); setNotice('पेमेंट नोंद अपडेट झाली.'); await loadAdminData();
  }
  async function deletePaymentRecord(p) {
    if(!window.confirm('ही फी जमा नोंद कायमची हटवायची?'))return;
    const {error:e}=await supabase.from('sb_fee_payments').delete().eq('id',p.id);
    if(e)return setError(e.message); setNotice('पेमेंट नोंद हटवली.'); await loadAdminData();
  }
  async function editNoticeRecord(n) {
    const title=window.prompt('सूचनेचे शीर्षक',n.title||''); if(title===null)return;
    const message=window.prompt('सूचना संदेश',n.message||''); if(message===null)return;
    const {error:e}=await supabase.from('sb_school_notices').update({title:title.trim(),message:message.trim()}).eq('id',n.id);
    if(e)return setError(e.message); setNotice('सूचना अपडेट झाली.'); await loadAdminData();
  }
  async function deleteNoticeRecord(n) {
    if(!window.confirm('ही सूचना कायमची हटवायची?'))return;
    const {error:e}=await supabase.from('sb_school_notices').delete().eq('id',n.id);
    if(e)return setError(e.message); setNotice('सूचना हटवली.'); await loadAdminData();
  }

  async function cancelStudent(id) {
    if (!window.confirm('या विद्यार्थ्याचे प्रवेश रद्द करायचे आहेत का? नोंद जतन राहील.')) return;
    setError(''); setNotice('');
    const { error: updateError } = await supabase.from('sb_students').update({ active: false }).eq('id', id);
    if (updateError) return setError(updateError.message);
    setNotice('प्रवेश रद्द केला. नोंद जतन केली आहे.'); await loadAdminData();
  }

  async function deleteStudent(id) {
    if (!window.confirm('ही विद्यार्थी नोंद कायमची हटवायची आहे का? ही कृती पूर्ववत करता येणार नाही.')) return;
    setError(''); setNotice('');
    const { error: deleteError } = await supabase.from('sb_students').delete().eq('id', id);
    if (deleteError) return setError(deleteError.message);
    setNotice('विद्यार्थी नोंद हटवली.'); await loadAdminData();
  }

  async function updateStudentMonthlyFee(studentId, amount) {
    const fee = Number(amount);
    if (!Number.isFinite(fee) || fee < 0) return setError('मासिक फी योग्य टाका.');
    const { error: updateError } = await supabase.from('sb_students').update({ monthly_fee: fee }).eq('id', studentId);
    if (updateError) return setError(updateError.message);
    setNotice('विद्यार्थ्याची मासिक फी अपडेट झाली.');
    await loadAdminData();
  }

  function captureCurrentGps(onSuccess) {
    if (!navigator.geolocation) {
      setError('या डिव्हाइसमध्ये GPS उपलब्ध नाही.');
      return;
    }
    setNotice('GPS स्थान घेत आहोत...');
    navigator.geolocation.getCurrentPosition(
      position => {
        const latitude = Number(position.coords.latitude.toFixed(6));
        const longitude = Number(position.coords.longitude.toFixed(6));
        onSuccess(latitude, longitude);
        setNotice('सध्याचे GPS स्थान मिळाले. योग्य असल्यास जतन करा.');
      },
      geoError => setError(geoError.code === 1
        ? 'GPS परवानगी द्या आणि पुन्हा प्रयत्न करा.'
        : 'GPS स्थान मिळाले नाही. फोनचे Location सुरू आहे का तपासा.'),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
    );
  }

  function fillStopGpsInForm(button, prefix) {
    const form = button.closest('form');
    captureCurrentGps((latitude, longitude) => {
      if (!form) return;
      form.elements[prefix + '_latitude'].value = latitude;
      form.elements[prefix + '_longitude'].value = longitude;
    });
  }

  async function updateStudentStopCoordinates(studentId, form) {
    const values = {};
    for (const key of ['pickup_latitude','pickup_longitude','drop_latitude','drop_longitude']) {
      const raw = form.elements[key].value.trim();
      values[key] = raw === '' ? null : Number(raw);
      if (values[key] !== null && !Number.isFinite(values[key])) return setError('कृपया योग्य GPS coordinates टाका.');
    }
    if ((values.pickup_latitude === null) !== (values.pickup_longitude === null) ||
        (values.drop_latitude === null) !== (values.drop_longitude === null)) {
      return setError('प्रत्येक ठिकाणासाठी Latitude आणि Longitude दोन्ही आवश्यक आहेत.');
    }
    if (values.pickup_latitude !== null && (Math.abs(values.pickup_latitude)>90 || Math.abs(values.pickup_longitude)>180)) return setError('Pickup coordinates मर्यादेबाहेर आहेत.');
    if (values.drop_latitude !== null && (Math.abs(values.drop_latitude)>90 || Math.abs(values.drop_longitude)>180)) return setError('Drop coordinates मर्यादेबाहेर आहेत.');
    const { error: saveError } = await supabase.from('sb_students').update(values).eq('id', studentId);
    if (saveError) return setError(saveError.message);
    setNotice('विद्यार्थ्याचे Pickup आणि Drop GPS स्थान जतन झाले.');
    await loadAdminData();
  }

  async function addStudent(e) {
    e.preventDefault(); setError(''); setNotice('');
    const fullName = studentForm.full_name.trim();
    const className = studentForm.class_name.trim();
    const parentPhone = studentForm.parent_phone.trim();
    if (!studentForm.bus_id) return setError('कृपया विद्यार्थ्यासाठी बस निवडा.');
    if (!/^\d{10}$/.test(parentPhone.replace(/\D/g, ''))) return setError('पालकांचा १० अंकी मोबाईल नंबर आवश्यक आहे.');
    if (!/^\d{6}$/.test(studentForm.parent_pin)) return setError('पालकांसाठी ६ अंकी PIN सेट करा.');
    const { data: duplicate, error: checkError } = await supabase.from('sb_students')
      .select('id').eq('full_name', fullName).eq('class_name', className)
      .eq('parent_phone', parentPhone).eq('active', true).limit(1);
    if (checkError) return setError(checkError.message);
    if (duplicate?.length) return setError('हीच विद्यार्थी नोंद आधीपासून उपलब्ध आहे. डुप्लिकेट नोंद जोडली जाणार नाही.');
    const { error: saveError } = await supabase.from('sb_students').insert({
      full_name: fullName, class_name: className,
      bus_id: studentForm.bus_id, parent_name: studentForm.parent_name.trim(),
      parent_phone: parentPhone, pickup_stop: studentForm.pickup_stop.trim(),
      pickup_latitude: studentForm.pickup_latitude === '' ? null : Number(studentForm.pickup_latitude),
      pickup_longitude: studentForm.pickup_longitude === '' ? null : Number(studentForm.pickup_longitude),
      drop_latitude: studentForm.drop_latitude === '' ? null : Number(studentForm.drop_latitude),
      drop_longitude: studentForm.drop_longitude === '' ? null : Number(studentForm.drop_longitude),
      monthly_fee: Number(studentForm.monthly_fee || 0), active: true
    });
    if (saveError) return setError(saveError.message);
    const { error: pinError } = await supabase.rpc('sb_set_parent_pin', { p_phone: parentPhone, p_pin: studentForm.parent_pin });
    setStudentForm({ full_name: '', class_name: '', bus_id: '', parent_name: '', parent_phone: '', parent_pin: '', pickup_stop: '', monthly_fee: '', pickup_latitude: '', pickup_longitude: '', drop_latitude: '', drop_longitude: '' });
    if (pinError) setError('विद्यार्थी नोंदला; मात्र PIN सेट करताना त्रुटी: ' + pinError.message);
    else setNotice('विद्यार्थी आणि पालक PIN यशस्वीपणे जतन झाले.');
    await loadAdminData();
  }

  const [activeDashboardSection, setActiveDashboardSection] = useState(null);
  const quickTiles = (items) => activeDashboardSection ? <button type="button" onClick={() => {setActiveDashboardSection(null); window.scrollTo({top:0,behavior:'smooth'});}} style={{margin:'12px 0 18px',padding:'12px 18px',border:0,borderRadius:12,background:'#172554',color:'#fff',fontWeight:800,fontSize:15,cursor:'pointer'}}>← Dashboard वर परत</button> : <div className="quick-tiles-grid">{items.map(item => <button className="quick-tile" key={item.id} type="button" onClick={() => {setActiveDashboardSection(item.id); setTimeout(() => document.getElementById(item.id)?.scrollIntoView({behavior:'smooth',block:'start'}),50);}} style={{background:item.bg}}><span className="quick-tile-icon">{item.icon}</span><span className="quick-tile-label">{item.label}</span></button>)}</div>;

  if (sessionLoading) return <div className="login"><h1>⭐ ७ स्टार प्रीस्कूल बस</h1><p>तुमचे लॉगिन तपासत आहोत...</p></div>;

  if (!session) return <div className="login login-showcase login-premium">
    <div className="login-topbar"><div className="language-picker"><label>Language / भाषा</label><select value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English</option><option value="mr">मराठी</option></select></div></div>
    <div className="login-layout">
      <aside className="login-welcome">
        <div className="login-logo-wrap"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="7 Star Preschool logo"/></div>
        <div className="login-school-name"><span>7 STAR</span><strong>PRESCHOOL</strong></div>
        <div className="login-app-label">SMART SCHOOL BUS APP</div>
        <h1>प्रत्येक प्रवासात<br/><em>सुरक्षिततेची साथ!</em></h1>
        <p className="login-welcome-copy">शाळा, चालक आणि पालक यांना जोडणारे स्मार्ट व्यासपीठ.</p>
        <div className="login-feature-list">
          <div><span>📍</span><b>बसचे थेट लोकेशन</b></div>
          <div><span>🔔</span><b>वेळेवर मोबाईल सूचना</b></div>
          <div><span>🧒</span><b>विद्यार्थ्यांची सुरक्षितता</b></div>
        </div>
        <div className="login-bottom-tag">⭐ LEARN&nbsp; • &nbsp;PLAY&nbsp; • &nbsp;GROW</div>
      </aside>
      <section className="login-access">
        <div className="login-access-heading"><span className="login-eyebrow">WELCOME BACK</span><h2>आपले स्वागत आहे!</h2><p>पुढे जाण्यासाठी आपल्या खात्यात प्रवेश करा.</p></div>
        <div className="login-method">
          <h3><span className="login-method-icon">🏫</span><span>शाळा / चालक लॉगिन</span></h3>
          <form onSubmit={login}>
            <label htmlFor="school-email">ई-मेल पत्ता</label>
            <input id="school-email" type="email" placeholder="उदा. school@example.com" value={email} onChange={e => setEmail(e.target.value)} required />
            <label htmlFor="school-password">गुप्तशब्द</label>
            <input id="school-password" type="password" placeholder="तुमचा गुप्तशब्द" value={password} onChange={e => setPassword(e.target.value)} required />
            <button type="submit">प्रवेश करा <span>→</span></button>
          </form>
        </div>
        <div className="login-divider"><span>किंवा पालक म्हणून प्रवेश करा</span></div>
        <div className="login-method parent-login">
          <h3><span className="login-method-icon">👨‍👩‍👧</span><span>पालक लॉगिन</span></h3>
          <form onSubmit={loginParentWithPin}>
            <label htmlFor="parent-mobile">मोबाईल क्रमांक</label>
            <input id="parent-mobile" type="tel" inputMode="numeric" maxLength="10" placeholder="१० अंकी मोबाईल क्रमांक" value={parentPhone} onChange={e => setParentPhone(e.target.value.replace(/\D/g, '').slice(0,10))} required />
            <label htmlFor="parent-pin">६ अंकी PIN</label>
            <input id="parent-pin" type="password" inputMode="numeric" maxLength="6" autoComplete="current-password" placeholder="शाळेने दिलेला PIN" value={parentPin} onChange={e => setParentPin(e.target.value.replace(/\D/g, '').slice(0,6))} required />
            <button type="submit" disabled={pinBusy}>{pinBusy ? 'कृपया थांबा...' : 'पालक लॉगिन करा'} <span>→</span></button>
          </form>
          <p className="login-hint">शाळेने दिलेला ६ अंकी PIN वापरा. SMS किंवा OTP लागत नाही.</p>
        </div>
        {error && <p className="error">{error}</p>}
        {notice && <p className="success">{notice}</p>}
        <p className="login-secure-note">🔒 आपली माहिती सुरक्षित ठेवली जाते.</p>
      </section>
    </div>
  </div>;

  async function logoutApp() {
    setError('');
    setNotice('');
    try {
      const { error: logoutError } = await supabase.auth.signOut({ scope: 'local' });
      if (logoutError) throw logoutError;
      setSession(null);
      setProfile(null);
      setBus(null);
      setRoute(null);
      setStudents([]);
      setTrip(null);
      setParentStudents([]);
      setDriverAbsences([]);
      setAdminAbsences([]);
      setPushEnabled(false);
      setPushSetupDone(false);
      setEmail('');
      setPassword('');
      setParentPhone('');
      setParentPin('');
      setNotice('तुम्ही सुरक्षितपणे Logout झाला आहात.');
    } catch (logoutError) {
      setError('Logout करताना अडचण आली: ' + (logoutError?.message || 'कृपया पुन्हा प्रयत्न करा.'));
    }
  }

  return <main>
    <style>{`
      .brand-lockup{display:flex;align-items:center;gap:12px;min-width:0}.brand-lockup img{width:58px;height:58px;object-fit:contain;flex:0 0 auto}.brand-lockup h1{margin:0;font-size:clamp(18px,3vw,28px)}@media(max-width:480px){.brand-lockup img{width:46px;height:46px}.brand-lockup{gap:8px}}
      .quick-tiles-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:14px;margin:16px auto 24px;width:100%;max-width:1120px;align-items:stretch}
      .quick-tile{width:100%;min-height:124px;border:1px solid rgba(30,64,175,.12);border-radius:20px;color:#172554;padding:14px 12px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;box-shadow:0 5px 16px rgba(15,23,42,.09);font-weight:800;font-size:15px;line-height:1.35;text-align:center;cursor:pointer;overflow-wrap:anywhere;transition:transform .16s ease,box-shadow .16s ease}
      .quick-tile:active{transform:scale(.98)}
      .quick-tile-icon{font-size:30px;line-height:1.1}
      .quick-tile-label{display:block;text-align:center}
      @media(max-width:480px){.quick-tiles-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0 20px}.quick-tile{min-height:116px;padding:12px 8px;border-radius:16px;font-size:14px}.quick-tile-icon{font-size:27px}}
    `}</style>
    <header className="app-header"><div className="brand-lockup"><img src={`${import.meta.env.BASE_URL}icon.svg`} alt="7 Star Preschool logo"/><div><h1><span>7 STAR</span> PRESCHOOL</h1><small>Bus Tracking &amp; School Management</small></div></div><div className="header-actions"><select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)}><option value="en">English</option><option value="mr">मराठी</option></select><button type="button" onClick={logoutApp}>बाहेर पडा</button></div></header>
    <div className="school-hero"><div className="hero-copy"><span className="hero-kicker">⭐ LEARN • PLAY • GROW</span><h2>आपल्या पाल्याच्या सुरक्षिततेसाठी...</h2><p>आता अधिक स्मार्ट पर्याय!</p><small>७ स्टार प्रीस्कूल • स्मार्ट स्कूल बस अॅप</small></div><div className="hero-bus" aria-hidden="true">🚌</div></div>
    {error && <p className="error">{error}</p>}
    {notice && <p className="success">{notice}</p>}

    {profile?.role === 'driver' && <>{quickTiles([{id:'driver-bus',icon:'🚌',label:'माझी बस',bg:'#dff4ff'},{id:'driver-route',icon:'🗺️',label:'बस मार्ग',bg:'#e8e5ff'},{id:'driver-trip',icon:'🚦',label:'फेरी सुरू / बंद',bg:'#fff0d6'},{id:'driver-students',icon:'👧',label:'विद्यार्थी',bg:'#dcfce7'},{id:'driver-attendance',icon:'📋',label:'उपस्थिती',bg:'#f3e8ff'},{id:'driver-absence',icon:'🚫',label:'अनुपस्थिती',bg:'#ffe4e6'},{id:'driver-notices',icon:'📢',label:'शाळेच्या सूचना',bg:'#fef3c7'},{id:'driver-push',icon:'🔔',label:'मोबाईल सूचना',bg:'#e0f2fe'}])}{schoolNotices.filter(n => n.is_active && (!n.expires_at || new Date(n.expires_at) > new Date()) && (n.target_type === 'all' || (n.target_type === 'bus' && n.target_bus_id === bus?.id) || (n.target_type === 'route' && busRoutes.some(r => r.id === n.target_route_id)))).length > 0 && <section id="driver-notices" style={{display: activeDashboardSection === 'driver-notices' ? 'block' : 'none'}}><h2>📢 शाळा व बस सूचना</h2>{schoolNotices.filter(n => n.is_active && (!n.expires_at || new Date(n.expires_at) > new Date()) && (n.target_type === 'all' || (n.target_type === 'bus' && n.target_bus_id === bus?.id) || (n.target_type === 'route' && busRoutes.some(r => r.id === n.target_route_id)))).map(n => <article key={n.id}><b>{n.title}</b><p>{n.message}</p></article>)}</section>}
      <section id="driver-push" style={{display: activeDashboardSection === 'driver-push' ? 'block' : 'none'}}><h2>🔔 चालक पुश सूचना</h2>
        <p>पालकांनी विद्यार्थी आज बसने येणार नसल्याची सूचना दिल्यावर या फोनवर लगेच संदेश मिळेल.</p>
        <button type="button" onClick={enablePushNotifications}>{pushEnabled ? 'पुश सूचना पुन्हा सुरू करा' : 'या फोनवर पुश सूचना सुरू करा'}</button>
      </section>
      <section id="driver-bus" style={{display: activeDashboardSection === 'driver-bus' ? 'block' : 'none'}}><h2>🚌 माझी बस</h2><h3>{bus?.bus_name || 'बसची नेमणूक झालेली नाही'}</h3>
        <p>बस क्रमांक: {bus?.registration_no || '—'}</p></section>
      <section id="driver-route" style={{display: activeDashboardSection === 'driver-route' ? 'block' : 'none'}}><h2>🗺️ माझे दोन्ही मार्ग</h2>
        <div className="header-actions"><button type="button" disabled={!!trip} onClick={() => { setRouteDirection('to_school'); setRoute(busRoutes.find(r => r.direction === 'to_school') || null); }}>शाळेत जाताना</button><button type="button" disabled={!!trip} onClick={() => { setRouteDirection('from_school'); setRoute(busRoutes.find(r => r.direction === 'from_school') || null); }}>शाळेतून येताना</button></div>
        <h3>{route?.route_name || 'या दिशेचा मार्ग उपलब्ध नाही'}</h3><p>{route?.details || ''}</p>
        {Array.isArray(route?.stops) && route.stops.filter(stop => { const stopName = typeof stop === 'string' ? stop : stop.name || stop.stop; return !driverAbsences.some(s => s.pickup_stop && s.pickup_stop === stopName); }).map((stop, i) => <p key={i}>📍 {typeof stop === 'string' ? stop : stop.name || stop.stop}</p>)}
      </section>
      <section id="driver-students" style={{display: activeDashboardSection === 'driver-students' ? 'block' : 'none'}}><h2>👧 विद्यार्थी ({students.length})</h2>
        {students.map(s => <article key={s.id}><b>{s.full_name}</b>
          <p>इयत्ता: {s.class_name}</p><p>थांबा: {s.pickup_stop || '—'}</p></article>)}
      </section>
      <section id="driver-trip" style={{display: activeDashboardSection === 'driver-trip' ? 'block' : 'none'}}><h2>बस फेरी व्यवस्थापन</h2>
        {trip ? <><p><b>सध्या सुरू असलेली फेरी:</b> {trip.direction === 'from_school' ? 'शाळेतून येताना' : 'शाळेत जाताना'}</p><button className="stop" onClick={endTrip}>बस फेरी समाप्त करा</button></> : <><label>फेरीची दिशा निवडा</label><select value={routeDirection} onChange={e => { setRouteDirection(e.target.value); setRoute(busRoutes.find(r => r.direction === e.target.value) || null); }}><option value="to_school">शाळेत जाताना (सकाळ)</option><option value="from_school">शाळेतून घरी (दुपारी)</option></select><button onClick={startTrip} disabled={!bus || !busRoutes.some(r => r.direction === routeDirection)}>बस फेरी सुरू करा</button>{!busRoutes.some(r => r.direction === routeDirection) && <p>या दिशेचा मार्ग उपलब्ध नाही. प्रशासकाने मार्ग सेट करावा.</p>}</>}
        {trip && <p>📍 {gpsMessage || 'GPS सुरू होत आहे...'}</p>}
      </section>
      <section id="driver-absence" style={{display: activeDashboardSection === 'driver-absence' ? 'block' : 'none'}}><h2>🚫 आज येणार नसलेले विद्यार्थी</h2>
        {driverAbsences.length ? driverAbsences.map(s => <article key={s.id}><b>{s.full_name}</b><p>आज अनुपस्थित — या विद्यार्थ्याच्या घरी थांबा घेऊ नका.</p></article>) : <p>आज अनुपस्थितीची कोणतीही सूचना नाही.</p>}
      </section>
      <section id="driver-attendance" style={{display: activeDashboardSection === 'driver-attendance' ? 'block' : 'none'}}><h2>👧 विद्यार्थ्यांची उपस्थिती</h2>
        {!trip && <p>फेरी सुरू केल्यानंतर उपस्थिती नोंदवता येईल.</p>}
        {trip && students.map(s => {
          const boardStatus = trip.direction === 'from_school' ? 'शाळेतून बसमध्ये चढला' : 'शाळेकडे बसमध्ये चढला';
          const arrivalStatus = trip.direction === 'from_school' ? 'घरी पोहोचला' : 'शाळेत पोहोचला';
          const boarded = attendanceRecords.some(a => a.student_id === s.id && a.status === boardStatus);
          const arrived = attendanceRecords.some(a => a.student_id === s.id && a.status === arrivalStatus);
          return <article key={s.id}><b>{s.full_name}</b><p>इयत्ता: {s.class_name} | थांबा: {s.pickup_stop || '—'}</p>
            <p>{boardStatus}: {boarded ? '✅ नोंद झाली' : 'नोंद नाही'}</p>
            <p>{arrivalStatus}: {arrived ? '✅ नोंद झाली' : 'नोंद नाही'}</p>
            <div className="header-actions"><button type="button" disabled={boarded} onClick={() => markAttendance(s,boardStatus)}>{boardStatus}</button>
            <button type="button" className="stop" disabled={arrived} onClick={() => markAttendance(s,arrivalStatus)}>{arrivalStatus}</button></div>
          </article>;
        })}
      </section>
    </>}

    {profile?.role === 'admin' && <>{quickTiles([{id:'admin-overview',icon:'📊',label:'डॅशबोर्ड',bg:'#dff4ff'},{id:'admin-students',icon:'👧',label:'विद्यार्थी',bg:'#dcfce7'},{id:'admin-buses',icon:'🚌',label:'बस व्यवस्थापन',bg:'#dbeafe'},{id:'admin-routes',icon:'🗺️',label:'बस मार्ग',bg:'#e8e5ff'},{id:'admin-fees',icon:'₹',label:'फी व पावती',bg:'#f3e8ff'},{id:'admin-attendance',icon:'📋',label:'उपस्थिती अहवाल',bg:'#fff0d6'},{id:'admin-notices',icon:'📢',label:'शाळेच्या सूचना',bg:'#fef3c7'},{id:'admin-absence',icon:'🚫',label:'अनुपस्थिती',bg:'#ffe4e6'},{id:'admin-push',icon:'🔔',label:'सूचना सेटिंग्ज',bg:'#e0f2fe'}])}
      <section id="admin-notices" style={{display: activeDashboardSection === 'admin-notices' ? 'block' : 'none'}}><h2>📢 शाळा व बस सूचना</h2>
        <p>सुट्टी, बस बंद, बस खराब किंवा उशीर याबाबत पालकांना ॲपमध्ये सूचना द्या.</p>
        <form onSubmit={publishSchoolNotice}>
          <label>सूचनेचा प्रकार</label>
          <select value={noticeForm.notice_type} onChange={e => setNoticeForm({...noticeForm,notice_type:e.target.value})}>
            <option value="school_holiday">आज शाळेला सुट्टी</option><option value="bus_cancelled">आज विद्यार्थी बसने येणार नाही</option><option value="bus_breakdown">बस खराब झाली आहे</option><option value="bus_delay">बस येण्यास उशीर</option><option value="regular_service">बस सेवा पुन्हा नियमित सुरू</option>
          </select>
          <input placeholder="सूचनेचे शीर्षक" value={noticeForm.title} onChange={e => setNoticeForm({...noticeForm,title:e.target.value})} required />
          <textarea placeholder="अधिक माहिती / कारण" value={noticeForm.message} onChange={e => setNoticeForm({...noticeForm,message:e.target.value})} rows="3" />
          {noticeForm.notice_type === 'bus_delay' && <><label>अंदाजे उशीर (मिनिटे)</label><input type="number" min="1" max="1440" value={noticeForm.delay_minutes} onChange={e => setNoticeForm({...noticeForm,delay_minutes:e.target.value})} /></>}
          <label>सूचना कोणाला पाठवायची?</label>
          <select value={noticeForm.target_type} onChange={e => setNoticeForm({...noticeForm,target_type:e.target.value,target_bus_id:'',target_route_id:''})}><option value="all">सर्व पालकांना</option><option value="bus">विशिष्ट बसच्या पालकांना</option><option value="route">विशिष्ट रूटच्या पालकांना</option></select>
          {noticeForm.target_type === 'bus' && <select value={noticeForm.target_bus_id} onChange={e => setNoticeForm({...noticeForm,target_bus_id:e.target.value})} required><option value="">बस निवडा</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_name}</option>)}</select>}
          {noticeForm.target_type === 'route' && <select value={noticeForm.target_route_id} onChange={e => setNoticeForm({...noticeForm,target_route_id:e.target.value})} required><option value="">रूट निवडा</option>{routes.map(r => <option key={r.id} value={r.id}>{r.route_name} — {r.direction === 'from_school' ? 'दुपार' : 'सकाळ'}</option>)}</select>}
          <label>सूचना किती वेळ दिसावी?</label><select value={noticeForm.expires_hours} onChange={e => setNoticeForm({...noticeForm,expires_hours:e.target.value})}><option value="12">१२ तास</option><option value="24">२४ तास</option><option value="48">२ दिवस</option><option value="168">७ दिवस</option><option value="0">मी बंद करेपर्यंत</option></select>
          <button type="submit" disabled={noticeBusy}>{noticeBusy ? 'प्रकाशित करत आहे...' : '📢 पालकांना सूचना प्रकाशित करा'}</button>
        </form>
        <h3>प्रकाशित सूचना</h3>
        {schoolNotices.length ? schoolNotices.map(n => <article key={n.id}><b>{n.title}</b><p>{n.message || '—'}</p><div className="header-actions"><button type="button" onClick={() => editNoticeRecord(n)}>✏️ दुरुस्त करा</button><button type="button" className="stop" onClick={() => deleteNoticeRecord(n)}>🗑️ हटवा</button></div><p>प्रकार: {n.notice_type} | {n.target_type === 'all' ? 'सर्व' : n.target_type === 'bus' ? (buses.find(b => b.id === n.target_bus_id)?.bus_name || 'विशिष्ट बस') : (routes.find(r => r.id === n.target_route_id)?.route_name || 'विशिष्ट रूट')}</p>{n.is_active && <button type="button" className="stop" onClick={() => deactivateSchoolNotice(n.id)}>सूचना बंद करा</button>}</article>) : <p>अजून कोणतीही सूचना नाही.</p>}
      </section>
      <section id="admin-push" style={{display: activeDashboardSection === 'admin-push' ? 'block' : 'none'}}><h2>🔔 पालक पुश सूचना सेटिंग</h2>
        <p>सुरक्षित VAPID Keys सर्व्हरवर तयार होतील आणि Private Key Supabase Vault मध्येच राहील.</p>
        <button type="button" onClick={setupPushNotifications} disabled={pushSetupBusy}>{pushSetupBusy ? 'सेटअप सुरू आहे...' : 'पुश सूचना सर्व्हर सेटअप करा'}</button>
        {pushSetupDone && <p>✅ Push सर्व्हर तयार आहे. पालक आता फोनवर सूचना सुरू करू शकतात.</p>}
      </section>
      <section id="admin-absence" style={{display: activeDashboardSection === 'admin-absence' ? 'block' : 'none'}}><h2>🚫 पालकांकडून आलेल्या अनुपस्थिती सूचना</h2>
        {adminAbsences.filter(a => !a.is_cancelled).length ? adminAbsences.filter(a => !a.is_cancelled).map(a => <article key={a.id}><b>{students.find(s => s.id === a.student_id)?.full_name || 'विद्यार्थी'}</b><p>तारीख: {a.absence_date} | कारण: {a.reason || 'दिलेली नाही'}</p></article>) : <p>सध्या अनुपस्थितीची सूचना नाही.</p>}
      </section>
      <section id="admin-attendance" style={{display: activeDashboardSection === 'admin-attendance' ? 'block' : 'none'}}><h2>👧 विद्यार्थ्यांची उपस्थिती अहवाल</h2>
        <label>अहवालाची तारीख निवडा</label>
        <input type="date" value={attendanceReportDate} onChange={e => setAttendanceReportDate(e.target.value)} />
        <p>आजचा अहवाल दररोज आपोआप अपडेट होतो. जुने अहवाल तारीख निवडून पाहता येतील.</p>
        {attendanceRecords.filter(a => a.attendance_date === attendanceReportDate).length ? attendanceRecords.filter(a => a.attendance_date === attendanceReportDate).map(a => <article key={a.id}><b>{students.find(s => s.id === a.student_id)?.full_name || 'विद्यार्थी'}</b><p>{a.attendance_date} — {a.trip_direction === 'from_school' ? 'शाळेतून घरी येताना' : 'शाळेत जाताना'} — {a.status}</p></article>) : <p>या तारखेसाठी उपस्थिती नोंद उपलब्ध नाही.</p>}
      </section>
      <section id="admin-overview" style={{display: activeDashboardSection === 'admin-overview' ? 'block' : 'none'}}><h2>👋 प्रशासक डॅशबोर्ड</h2><p>आपले स्वागत आहे, {profile.full_name}</p>
        <p>एकूण बसेस: <b>{buses.length}</b>　मार्ग: <b>{routes.length}</b>　विद्यार्थी: <b>{students.length}</b></p>
      </section>

      <section id="admin-fees" style={{display: activeDashboardSection === 'admin-fees' ? 'block' : 'none'}}><h2>💰 फी व्यवस्थापन</h2>
        <p>एकूण फी नोंदी: <b>{feeRecords.length}</b>　एकूण जमा: <b>₹{feePayments.reduce((sum,p) => sum + Number(p.amount || 0), 0).toLocaleString('en-IN')}</b>　एकूण बाकी: <b>₹{feeRecords.reduce((sum,f) => sum + balanceForFee(f), 0).toLocaleString('en-IN')}</b></p>
        <h3>विद्यार्थ्याचे मासिक फी ठरवा</h3>
        <form onSubmit={saveFee}>
          <label>विद्यार्थी निवडा</label>
          <select value={feeForm.student_id} onChange={e => { const selected = students.find(s => s.id === e.target.value); setFeeForm({...feeForm,student_id:e.target.value,total_fee:selected?.monthly_fee ? String(selected.monthly_fee) : ''}); }} required>
            <option value="">विद्यार्थी निवडा</option>{students.filter(s => s.active).map(s => <option key={s.id} value={s.id}>{s.full_name} - {s.class_name}</option>)}
          </select>
          <label>महिना निवडा</label><input type="month" value={feeForm.academic_year} onChange={e => setFeeForm({...feeForm,academic_year:e.target.value})} required />
          <input type="number" min="0" step="0.01" placeholder="त्या महिन्याची फी (₹)" value={feeForm.total_fee} onChange={e => setFeeForm({...feeForm,total_fee:e.target.value})} required />
          <label>फी भरण्याची अंतिम तारीख</label>
          <input type="date" value={feeForm.due_date} onChange={e => setFeeForm({...feeForm,due_date:e.target.value})} />
          <input placeholder="शेरा (ऐच्छिक)" value={feeForm.notes} onChange={e => setFeeForm({...feeForm,notes:e.target.value})} />
          <button type="submit">फी नोंद जतन करा</button>
        </form>
        <h3>फी जमा करा</h3>
        <form onSubmit={addPayment}>
          <label>विद्यार्थी व शैक्षणिक वर्ष</label>
          <select value={paymentForm.fee_record_id} onChange={e => setPaymentForm({...paymentForm,fee_record_id:e.target.value})} required>
            <option value="">फी नोंद निवडा</option>{feeRecords.map(f => <option key={f.id} value={f.id}>{students.find(s => s.id === f.student_id)?.full_name || 'विद्यार्थी'} - {f.academic_year} (बाकी ₹{balanceForFee(f).toLocaleString('en-IN')})</option>)}
          </select>
          <input type="number" min="0.01" step="0.01" placeholder="जमा रक्कम (₹)" value={paymentForm.amount} onChange={e => setPaymentForm({...paymentForm,amount:e.target.value})} required />
          <label>जमा तारीख</label>
          <input type="date" value={paymentForm.payment_date} onChange={e => setPaymentForm({...paymentForm,payment_date:e.target.value})} required />
          <select value={paymentForm.payment_mode} onChange={e => setPaymentForm({...paymentForm,payment_mode:e.target.value})}><option>रोख</option><option>यूपीआय</option><option>बँक हस्तांतरण</option><option>धनादेश</option></select>
          <input placeholder="पावती क्रमांक / शेरा" value={paymentForm.receipt_note} onChange={e => setPaymentForm({...paymentForm,receipt_note:e.target.value})} />
          <button type="submit">फी जमा नोंदवा</button>
        </form>
        <h3>विद्यार्थीनिहाय जमा व बाकी</h3>
        {feeRecords.map(f => { const student = students.find(s => s.id === f.student_id); return <article key={f.id}>
          <b>{student?.full_name || 'विद्यार्थी'} - {f.academic_year}</b>
          <p>महिन्याची फी: ₹{Number(f.total_fee).toLocaleString('en-IN')} | जमा: ₹{paidForFee(f.id).toLocaleString('en-IN')} | बाकी: <b>₹{balanceForFee(f).toLocaleString('en-IN')}</b></p>
          <p>अंतिम तारीख: {f.due_date || 'निश्चित नाही'}</p><div className="header-actions"><button type="button" onClick={() => editFeeRecord(f)}>✏️ फी दुरुस्त करा</button><button type="button" className="stop" onClick={() => deleteFeeRecord(f)}>🗑️ फी हटवा</button></div>
          {feePayments.filter(p => p.fee_record_id === f.id).map(p => <p key={p.id}>जमा: ₹{Number(p.amount).toLocaleString('en-IN')} — {p.payment_date} <button type="button" onClick={() => printFeeReceipt(p,f,student)}>पावती प्रिंट / PDF</button> <button type="button" onClick={() => editPaymentRecord(p)}>✏️ दुरुस्त</button> <button type="button" className="stop" onClick={() => deletePaymentRecord(p)}>🗑️ हटवा</button></p>)}
          {balanceForFee(f) > 0 && student && <button type="button" onClick={() => sendFeeReminder(student,f)}>पालकांना व्हॉट्सॲप स्मरणसंदेश पाठवा</button>}
        </article>; })}
      </section>

      <section id="admin-buses" style={{display: activeDashboardSection === 'admin-buses' ? 'block' : 'none'}}><h2>🚌 बस व्यवस्थापन</h2>
        <form onSubmit={addBus}>
          <input placeholder="बसचे नाव" value={busForm.bus_name} onChange={e => setBusForm({...busForm,bus_name:e.target.value})} required />
          <input placeholder="गाडी क्रमांक" value={busForm.registration_no} onChange={e => setBusForm({...busForm,registration_no:e.target.value})} required />
          <label>चालक निवडा</label>
          <select value={busForm.driver_user_id} onChange={e => setBusForm({...busForm,driver_user_id:e.target.value})}>
            <option value="">चालक नंतर निवडा</option>
            {drivers.map(d => <option key={d.user_id} value={d.user_id}>{d.full_name}</option>)}
          </select>
          <input type="number" min="1" placeholder="बसची प्रवासी क्षमता" value={busForm.capacity} onChange={e => setBusForm({...busForm,capacity:e.target.value})} />
          <button type="submit">+ बस जोडा</button>
        </form>
        {buses.map(b => <article key={b.id}><b>{b.bus_name}</b><p>क्रमांक: {b.registration_no} | चालक: {b.driver_name || 'नेमणूक केलेली नाही'} | क्षमता: {b.capacity || '—'}</p><div className="header-actions"><button type="button" onClick={() => editBusRecord(b)}>✏️ दुरुस्त करा</button><button type="button" className="stop" onClick={() => deleteBusRecord(b)}>🗑️ हटवा</button></div></article>)}
      </section>

      <section id="admin-routes" style={{display: activeDashboardSection === 'admin-routes' ? 'block' : 'none'}}><h2>🗺️ बस मार्ग व्यवस्थापन</h2>
        <form onSubmit={addRoute}>
          <input placeholder="मार्गाचे नाव" value={routeForm.route_name} onChange={e => setRouteForm({...routeForm,route_name:e.target.value})} required />
          <input placeholder="मार्गाची माहिती" value={routeForm.details} onChange={e => setRouteForm({...routeForm,details:e.target.value})} />
          <label>बस निवडा</label>
          <select value={routeForm.bus_id} onChange={e => setRouteForm({...routeForm,bus_id:e.target.value})}>
            <option value="">बस निवडा</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_name} ({b.registration_no})</option>)}
          </select>
          <label>मार्गाची दिशा</label><select value={routeForm.direction} onChange={e => setRouteForm({...routeForm,direction:e.target.value})}><option value="to_school">शाळेत जाताना (सकाळ)</option><option value="from_school">शाळेतून घरी (दुपारी)</option></select>
          <input placeholder="थांब्यांची नावे (स्वल्पविरामाने वेगळी लिहा)" value={routeForm.stops} onChange={e => setRouteForm({...routeForm,stops:e.target.value})} />
          <button type="submit">+ मार्ग जोडा</button>
        </form>
        {routes.map(r => <article key={r.id}><b>{r.route_name}</b><p>{r.direction === 'from_school' ? 'शाळेतून घरी (दुपारी)' : 'शाळेत जाताना (सकाळ)'}</p><p>{r.details}</p><p>थांबे: {(r.stops || []).map(x => typeof x === 'string' ? x : x.name || x.stop).join(', ')}</p><div className="header-actions"><button type="button" onClick={() => editRouteRecord(r)}>✏️ दुरुस्त करा</button><button type="button" className="stop" onClick={() => deleteRouteRecord(r)}>🗑️ हटवा</button></div></article>)}
      </section>

      <section id="admin-students" style={{display: activeDashboardSection === 'admin-students' ? 'block' : 'none'}}><h2>👧 विद्यार्थी नोंदणी आणि व्यवस्थापन</h2>
        <form onSubmit={addStudent}>
          <input placeholder="विद्यार्थ्याचे संपूर्ण नाव" value={studentForm.full_name} onChange={e => setStudentForm({...studentForm,full_name:e.target.value})} required />
          <input placeholder="वर्ग (उदा. बालवाडी, एलकेजी, यूकेजी)" value={studentForm.class_name} onChange={e => setStudentForm({...studentForm,class_name:e.target.value})} />
          <label>बस निवडा</label>
          <select value={studentForm.bus_id} onChange={e => setStudentForm({...studentForm,bus_id:e.target.value})} required>
            <option value="">बस निवडा (अनिवार्य)</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_name}</option>)}
          </select>
          <input placeholder="पालकांचे पूर्ण नाव" value={studentForm.parent_name} onChange={e => setStudentForm({...studentForm,parent_name:e.target.value})} />
          <input type="tel" maxLength="10" placeholder="पालकांचा मोबाईल क्रमांक" value={studentForm.parent_phone} onChange={e => setStudentForm({...studentForm,parent_phone:e.target.value.replace(/\D/g,'').slice(0,10)})} required />
          <input type="password" inputMode="numeric" maxLength="6" placeholder="पालकांचा PIN (६ अंकी)" value={studentForm.parent_pin} onChange={e => setStudentForm({...studentForm,parent_pin:e.target.value.replace(/\D/g,'').slice(0,6)})} required />
          <input type="number" min="0" step="0.01" placeholder="मासिक फी (₹)" value={studentForm.monthly_fee} onChange={e => setStudentForm({...studentForm,monthly_fee:e.target.value})} required />
          <input placeholder="विद्यार्थ्याचा बस थांबा" value={studentForm.pickup_stop} onChange={e => setStudentForm({...studentForm,pickup_stop:e.target.value})} />
          <p><b>Pickup GPS स्थान (ऐच्छिक)</b></p>
          <div className="header-actions"><input type="number" step="any" placeholder="Pickup Latitude" value={studentForm.pickup_latitude} onChange={e => setStudentForm({...studentForm,pickup_latitude:e.target.value})} /><input type="number" step="any" placeholder="Pickup Longitude" value={studentForm.pickup_longitude} onChange={e => setStudentForm({...studentForm,pickup_longitude:e.target.value})} /></div>
          <button type="button" onClick={() => captureCurrentGps((latitude, longitude) => setStudentForm(current => ({...current,pickup_latitude:String(latitude),pickup_longitude:String(longitude)})))}>📍 सध्याचे स्थान पिकअप म्हणून निवडा</button>
          <p><b>Drop GPS स्थान (ऐच्छिक)</b></p>
          <div className="header-actions"><input type="number" step="any" placeholder="Drop Latitude" value={studentForm.drop_latitude} onChange={e => setStudentForm({...studentForm,drop_latitude:e.target.value})} /><input type="number" step="any" placeholder="Drop Longitude" value={studentForm.drop_longitude} onChange={e => setStudentForm({...studentForm,drop_longitude:e.target.value})} /></div>
          <button type="button" onClick={() => captureCurrentGps((latitude, longitude) => setStudentForm(current => ({...current,drop_latitude:String(latitude),drop_longitude:String(longitude)})))}>📍 सध्याचे स्थान ड्रॉप म्हणून निवडा</button>
          <button type="submit">+ विद्यार्थी नोंदवा</button>
        </form>
        {students.map(s => <article key={s.id}><b>{s.full_name}</b><div className="header-actions"><button type="button" onClick={() => editStudentRecord(s)}>✏️ माहिती दुरुस्त करा</button><button type="button" className="stop" onClick={() => deleteStudent(s.id)}>🗑️ कायमचे हटवा</button></div><p>इयत्ता: {s.class_name || '—'} | बस: {buses.find(b => b.id === s.bus_id)?.bus_name || 'नेमणूक केलेली नाही'}</p><p>पालक: {s.parent_name || '—'} | मोबाईल: {s.parent_phone || '—'} | थांबा: {s.pickup_stop || '—'}</p><p>मासिक फी: ₹{Number(s.monthly_fee || 0).toLocaleString('en-IN')}</p><details><summary>📍 Pickup / Drop GPS स्थान सेट करा</summary><form onSubmit={e => { e.preventDefault(); updateStudentStopCoordinates(s.id, e.currentTarget); }}><label>Pickup Latitude</label><input name="pickup_latitude" type="number" step="any" defaultValue={s.pickup_latitude ?? ''} placeholder="उदा. 19.123456" /><label>Pickup Longitude</label><input name="pickup_longitude" type="number" step="any" defaultValue={s.pickup_longitude ?? ''} placeholder="उदा. 74.123456" /><button type="button" onClick={e => fillStopGpsInForm(e.currentTarget,'pickup')}>📍 सध्याचे स्थान पिकअप म्हणून निवडा</button><label>Drop Latitude</label><input name="drop_latitude" type="number" step="any" defaultValue={s.drop_latitude ?? ''} placeholder="उदा. 19.123456" /><label>Drop Longitude</label><input name="drop_longitude" type="number" step="any" defaultValue={s.drop_longitude ?? ''} placeholder="उदा. 74.123456" /><button type="button" onClick={e => fillStopGpsInForm(e.currentTarget,'drop')}>📍 सध्याचे स्थान ड्रॉप म्हणून निवडा</button><button type="submit">GPS स्थान जतन करा</button></form></details><form onSubmit={e => { e.preventDefault(); updateStudentMonthlyFee(s.id, e.currentTarget.elements.monthly_fee.value); }}><input name="monthly_fee" type="number" min="0" step="0.01" defaultValue={s.monthly_fee || 0} placeholder="मासिक फी (₹)" required /><button type="submit">मासिक फी अपडेट करा</button></form>{s.active && <form onSubmit={e => { e.preventDefault(); setParentPinForStudent(s); }}><input type="password" inputMode="numeric" maxLength="6" placeholder="पालकांचा ६ अंकी PIN" value={pinInputs[s.id] || ''} onChange={e => setPinInputs(current => ({...current,[s.id]:e.target.value.replace(/\D/g,'').slice(0,6)}))} required /><button type="submit">PIN सेट / बदल करा</button></form>}<p>प्रवेश स्थिती: {s.active ? 'प्रवेश सुरू' : 'प्रवेश रद्द'}</p>{s.active && <button type="button" className="stop" onClick={() => cancelStudent(s.id)}>प्रवेश रद्द करा</button>} <button type="button" onClick={() => deleteStudent(s.id)}>नोंद कायमची हटवा</button></article>)}
      </section>
    </>}

    {profile?.role === 'parent' && arrivalAlerts.length > 0 && <section style={{border:'2px solid #16a34a',background:'#f0fdf4'}}>
      <h2>🔔 बस जवळ येत आहे!</h2>
      {arrivalAlerts.map(alert => <article key={alert.id}>
        <b>{alert.studentName}</b>
        <p>बस {alert.stopName} पासून सुमारे {alert.distance} मीटर अंतरावर आहे.</p>
        <p>{alert.etaMinutes ? 'बस अंदाजे ' + alert.etaMinutes + ' मिनिटांत पोहोचेल.' : 'बस थांब्याजवळ आली आहे.'} कृपया तयार राहा. हा GPS वेगावर आधारित अंदाज आहे.</p>
        <button type="button" onClick={() => setArrivalAlerts(current => current.filter(item => item.id !== alert.id))}>ठीक आहे</button>
      </article>)}
    </section>}
    {profile?.role === 'parent' && <>{quickTiles([{id:'parent-live',icon:'📍',label:'बसचे थेट स्थान',bg:'#dff4ff'},{id:'parent-attendance',icon:'📋',label:'उपस्थिती अहवाल',bg:'#dcfce7'},{id:'parent-fees',icon:'₹',label:'फी व पावती',bg:'#f3e8ff'},{id:'parent-absence',icon:'🚫',label:'आज विद्यार्थी बसने येणार नाही',bg:'#ffe4e6'},{id:'parent-notices',icon:'📢',label:'शाळेच्या सूचना',bg:'#fef3c7'},{id:'parent-push',icon:'🔔',label:'बसच्या सूचना',bg:'#e0f2fe'}])}{schoolNotices.filter(n => n.is_active && (!n.expires_at || new Date(n.expires_at) > new Date()) && (n.target_type === 'all' || (n.target_type === 'bus' && parentStudents.some(s => s.bus_id === n.target_bus_id)) || (n.target_type === 'route' && routes.some(r => r.id === n.target_route_id && parentStudents.some(s => s.bus_id === r.bus_id))))).length > 0 && <section id="parent-notices" style={{display: activeDashboardSection === 'parent-notices' ? 'block' : 'none',border:'2px solid #f59e0b',background:'#fffbeb'}}><h2>📢 शाळा व बस सूचना</h2>{schoolNotices.filter(n => n.is_active && (!n.expires_at || new Date(n.expires_at) > new Date()) && (n.target_type === 'all' || (n.target_type === 'bus' && parentStudents.some(s => s.bus_id === n.target_bus_id)) || (n.target_type === 'route' && routes.some(r => r.id === n.target_route_id && parentStudents.some(s => s.bus_id === r.bus_id))))).map(n => <article key={n.id}><b>{n.title}</b>{n.notice_type === 'bus_delay' && n.delay_minutes && <p>अंदाजे उशीर: {n.delay_minutes} मिनिटे</p>}<p>{n.message}</p><small>{new Date(n.created_at).toLocaleString('mr-IN')}</small></article>)}</section>}<section><h2>👨‍👩‍👧 पालक विभाग</h2><p>आपले स्वागत आहे, {profile.full_name}</p></section>
      <section id="parent-push" style={{display: activeDashboardSection === 'parent-push' ? 'block' : 'none'}}><h2>🔔 फोनवर पुश सूचना</h2>
        <button type="button" onClick={enablePushNotifications}>{pushEnabled ? 'पुश सूचना पुन्हा सुरू करा' : 'या फोनवर पुश सूचना सुरू करा'}</button>
        <p>हे एकदाच करा. त्यानंतर बस थांब्यापासून अंदाजे ५ मिनिटांच्या अंतरावर आली की सूचना मिळू शकते. फोनवर इंटरनेट आणि ब्राउझरमधील सूचना सुरू ठेवा.</p>
      </section>
      <section id="parent-absence" style={{display: activeDashboardSection === 'parent-absence' ? 'block' : 'none'}}><h2>🚫 आज बसने येणार नाही</h2>
        <p>विद्यार्थी आज किंवा पुढील दिवशी बसने येणार नसेल, तर इथून आधीच कळवा. चालकला त्या दिवशी तुमच्या घरी थांबावे लागणार नाही.</p>
        <form onSubmit={saveStudentAbsence}>
          <label>विद्यार्थी निवडा</label>
          <select value={absenceStudentId} onChange={e => setAbsenceStudentId(e.target.value)} required>
            <option value="">विद्यार्थी निवडा</option>
            {parentStudents.map(s => <option key={s.id} value={s.id}>{s.full_name}</option>)}
          </select>
          <label>तारीख</label><input type="date" value={absenceDate} min={new Date().toLocaleDateString('en-CA')} onChange={e => setAbsenceDate(e.target.value)} required />
          <label>कारण (ऐच्छिक)</label><input value={absenceReason} onChange={e => setAbsenceReason(e.target.value)} placeholder="उदा. तब्येत ठीक नाही / सुट्टी" />
          <button type="submit" disabled={absenceBusy || !parentStudents.length}>{absenceBusy ? 'सूचना पाठवत आहे...' : 'अनुपस्थितीची सूचना पाठवा'}</button>
        </form>
        <h3>माझ्या अनुपस्थितीच्या सूचना</h3>
        {parentAbsences.length ? parentAbsences.map(a => <article key={a.id}><b>{parentStudents.find(s => s.id === a.student_id)?.full_name || 'विद्यार्थी'}</b><p>{a.absence_date} — {a.is_cancelled ? 'रद्द केली' : 'सूचना पाठवली'}</p>{a.reason && <p>कारण: {a.reason}</p>}{!a.is_cancelled && a.absence_date >= new Date().toLocaleDateString('en-CA') && <button type="button" className="stop" onClick={() => cancelStudentAbsence(a.id)}>सूचना रद्द करा</button>}</article>) : <p>अजून कोणतीही सूचना पाठवलेली नाही.</p>}
      </section>
      <section id="parent-live" style={{display: activeDashboardSection === 'parent-live' ? 'block' : 'none'}}><h2>🚌 तुमच्या बसचे थेट स्थान</h2>
        {parentStudents.map(s => {
          const location = latestLocations.find(item => item.bus_id === s.bus_id);
          return <article key={s.id}><b>{s.full_name}</b><p>बस: {buses.find(b => b.id === s.bus_id)?.bus_name || 'नेमलेली बस'}</p>
            {location ? <><p>शेवटचे अपडेट: {new Date(location.recorded_at).toLocaleString("mr-IN")}</p><StarLiveMap location={location} student={s} visible={activeDashboardSection === 'parent-live'} /></> : <><p>स्थान अजून उपलब्ध नाही. चालकाने फेरी सुरू केल्यावर दिसेल.</p><StarLiveMap student={s} visible={activeDashboardSection === 'parent-live'} /></>}
          </article>;
        })}
        {!parentStudents.length && <p>आपल्या खात्याशी विद्यार्थी जोडलेला नाही. कृपया शाळेशी संपर्क साधा.</p>}
      </section>
      <section id="parent-attendance" style={{display: activeDashboardSection === 'parent-attendance' ? 'block' : 'none'}}><h2>📋 पालक उपस्थिती</h2>
        {parentStudents.map(s => <article key={s.id}><b>{s.full_name}</b>
          {attendanceRecords.filter(a => a.student_id === s.id).length
            ? attendanceRecords.filter(a => a.student_id === s.id).map(a => <p key={a.id}>{a.attendance_date} — {a.trip_direction === 'from_school' ? 'शाळेतून घरी येताना' : 'शाळेत जाताना'} — {a.status}</p>)
            : <p>अजून उपस्थिती नोंद नाही.</p>}
        </article>)}
      </section>
      <section id="parent-fees" style={{display: activeDashboardSection === 'parent-fees' ? 'block' : 'none'}}><h2>💰 माझ्या पाल्याची फी</h2>
        {parentStudents.map(s => <article key={s.id}><b>{s.full_name}</b><p>वर्ग: {s.class_name || '—'}</p><p>ठरलेली मासिक फी: ₹{Number(s.monthly_fee || 0).toLocaleString('en-IN')}</p>
          {feeRecords.filter(f => f.student_id === s.id).map(f => <div key={f.id}><p>महिना: {f.academic_year}</p>
            <p>एकूण फी: ₹{Number(f.total_fee).toLocaleString('en-IN')} | जमा: ₹{paidForFee(f.id).toLocaleString('en-IN')} | बाकी: <b>₹{balanceForFee(f).toLocaleString('en-IN')}</b></p>
            <p>अंतिम तारीख: {f.due_date || '—'}</p>
            <p>जमा नोंदी:</p>{feePayments.filter(p => p.fee_record_id === f.id).map(p => <p key={p.id}>{p.payment_date} — ₹{Number(p.amount).toLocaleString('en-IN')} ({p.payment_mode}) <button type="button" onClick={() => printFeeReceipt(p,f,s)}>पावती डाउनलोड / प्रिंट</button></p>)}
          </div>)}
          {!feeRecords.some(f => f.student_id === s.id) && <p>फीची नोंद अद्याप उपलब्ध नाही.</p>}
        </article>)}
        {!parentStudents.length && <p>आपल्या खात्याशी विद्यार्थी जोडलेला नाही. कृपया शाळेशी संपर्क साधा.</p>}
      </section></>}
    {!profile && <p>वापरकर्त्याची माहिती उपलब्ध नाही.</p>}
  </main>;
}
