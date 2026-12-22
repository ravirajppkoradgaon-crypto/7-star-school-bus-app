import React, { useEffect, useState } from 'react';
import { supabase } from './supabase';

export default function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [bus, setBus] = useState(null);
  const [route, setRoute] = useState(null);
  const [students, setStudents] = useState([]);
  const [trip, setTrip] = useState(null);
  const [buses, setBuses] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busForm, setBusForm] = useState({ bus_name: '', registration_no: '', driver_user_id: '', capacity: '10' });
  const [routeForm, setRouteForm] = useState({ route_name: '', details: '', bus_id: '', stops: '' });
  const [studentForm, setStudentForm] = useState({ full_name: '', class_name: '', bus_id: '', parent_name: '', parent_phone: '', pickup_stop: '' });

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_, nextSession) => setSession(nextSession));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadData();
    else {
      setProfile(null); setBus(null); setRoute(null); setStudents([]);
      setBuses([]); setRoutes([]); setDrivers([]);
    }
  }, [session]);

  async function loadData() {
    setError('');
    const { data: p, error: pe } = await supabase.from('sb_profiles')
      .select('*').eq('user_id', session.user.id).maybeSingle();
    if (pe) return setError(pe.message);
    setProfile(p);
    if (p?.role === 'admin') await loadAdminData();
    if (p?.role === 'driver') await loadDriverData();
  }

  async function loadAdminData() {
    const [b, r, s, d] = await Promise.all([
      supabase.from('sb_buses').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_routes').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_students').select('*').order('created_at', { ascending: false }),
      supabase.from('sb_profiles').select('user_id,full_name,phone').eq('role', 'driver')
    ]);
    const problem = b.error || r.error || s.error || d.error;
    if (problem) return setError(problem.message);
    setBuses(b.data || []); setRoutes(r.data || []); setStudents(s.data || []); setDrivers(d.data || []);
  }

  async function loadDriverData() {
    const { data: b, error: be } = await supabase.from('sb_buses').select('*')
      .eq('driver_user_id', session.user.id).maybeSingle();
    if (be) return setError(be.message);
    setBus(b);
    if (!b) { setRoute(null); setStudents([]); setTrip(null); return; }
    const [r, s, t] = await Promise.all([
      supabase.from('sb_routes').select('*').eq('bus_id', b.id),
      supabase.from('sb_students').select('*').eq('bus_id', b.id).eq('active', true),
      supabase.from('sb_trips').select('*').eq('bus_id', b.id)
        .eq('driver_user_id', session.user.id).is('ended_at', null).limit(1)
    ]);
    const problem = r.error || s.error || t.error;
    if (problem) return setError(problem.message);
    setRoute(r.data?.[0] || null); setStudents(s.data || []); setTrip(t.data?.[0] || null);
  }

  async function login(e) {
    e.preventDefault(); setError('');
    const { error: loginError } = await supabase.auth.signInWithPassword({ email, password });
    if (loginError) setError(loginError.message);
  }

  async function startTrip() {
    const { data, error: tripError } = await supabase.from('sb_trips').insert({
      bus_id: bus.id, driver_user_id: session.user.id,
      started_at: new Date().toISOString(), status: 'started'
    }).select().single();
    if (tripError) setError(tripError.message); else setTrip(data);
  }

  async function endTrip() {
    const { error: tripError } = await supabase.from('sb_trips')
      .update({ ended_at: new Date().toISOString(), status: 'completed' }).eq('id', trip.id);
    if (tripError) setError(tripError.message); else setTrip(null);
  }

  async function addBus(e) {
    e.preventDefault(); setError(''); setNotice('');
    const driver = drivers.find(x => x.user_id === busForm.driver_user_id);
    const { error: saveError } = await supabase.from('sb_buses').insert({
      bus_name: busForm.bus_name.trim(), registration_no: busForm.registration_no.trim(),
      driver_user_id: busForm.driver_user_id || null, driver_name: driver?.full_name || null,
      driver_phone: driver?.phone || null, capacity: Number(busForm.capacity) || null
    });
    if (saveError) return setError(saveError.message);
    setBusForm({ bus_name: '', registration_no: '', driver_user_id: '', capacity: '10' });
    setNotice('बस यशस्वीपणे जोडली.'); await loadAdminData();
  }

  async function addRoute(e) {
    e.preventDefault(); setError(''); setNotice('');
    const stops = routeForm.stops.split(',').map(x => x.trim()).filter(Boolean);
    const { error: saveError } = await supabase.from('sb_routes').insert({
      route_name: routeForm.route_name.trim(), details: routeForm.details.trim(),
      bus_id: routeForm.bus_id || null, stops
    });
    if (saveError) return setError(saveError.message);
    setRouteForm({ route_name: '', details: '', bus_id: '', stops: '' });
    setNotice('मार्ग यशस्वीपणे जोडला.'); await loadAdminData();
  }

  async function cancelStudent(id) {
    if (!window.confirm('या विद्यार्थ्याचे प्रवेश रद्द करायचे आहेत का? नोंद जतन राहील.')) return;
    setError(''); setNotice('');
    const { error: updateError } = await supabase.from('sb_students').update({ active: false }).eq('id', id);
    if (updateError) return setError(updateError.message);
    setNotice('प्रवेश रद्द केला. नोंद जतन केली आहे.'); await loadAdminData();
  }

  async function deleteStudent(id) {
    if (!window.confirm('ही विद्यार्थी नोंद कायमची पुसून टाकायची आहे का? ही कृती पूर्ववत करता येणार नाही.')) return;
    setError(''); setNotice('');
    const { error: deleteError } = await supabase.from('sb_students').delete().eq('id', id);
    if (deleteError) return setError(deleteError.message);
    setNotice('विद्यार्थी नोंद हटवली.'); await loadAdminData();
  }

  async function addStudent(e) {
    e.preventDefault(); setError(''); setNotice('');
    const fullName = studentForm.full_name.trim();
    const className = studentForm.class_name.trim();
    const parentPhone = studentForm.parent_phone.trim();
    if (!studentForm.bus_id) return setError('कृपया विद्यार्थ्यासाठी बस निवडा.');
    const { data: duplicate, error: checkError } = await supabase.from('sb_students')
      .select('id').eq('full_name', fullName).eq('class_name', className)
      .eq('parent_phone', parentPhone).eq('active', true).limit(1);
    if (checkError) return setError(checkError.message);
    if (duplicate?.length) return setError('हीच विद्यार्थी नोंद आधीपासून उपलब्ध आहे. डुप्लिकेट नोंद जोडली जाणार नाही.');
    const { error: saveError } = await supabase.from('sb_students').insert({
      full_name: fullName, class_name: className,
      bus_id: studentForm.bus_id, parent_name: studentForm.parent_name.trim(),
      parent_phone: parentPhone, pickup_stop: studentForm.pickup_stop.trim(),
      active: true
    });
    if (saveError) return setError(saveError.message);
    setStudentForm({ full_name: '', class_name: '', bus_id: '', parent_name: '', parent_phone: '', pickup_stop: '' });
    setNotice('विद्यार्थी यशस्वीपणे जोडला.'); await loadAdminData();
  }

  if (!session) return <div className="login">
    <h1>⭐ ७ स्टार प्रीस्कूल बस</h1><h2>शाळेची बस व्यवस्थापन प्रणाली</h2>
    <form onSubmit={login}>
      <input type="email" placeholder="ई-मेल पत्ता" value={email} onChange={e => setEmail(e.target.value)} required />
      <input type="password" placeholder="गुप्तशब्द" value={password} onChange={e => setPassword(e.target.value)} required />
      <button type="submit">प्रवेश करा</button>
    </form>
    {error && <p className="error">{error}</p>}
  </div>;

  return <main>
    <header><h1>⭐ ७ स्टार प्रीस्कूल बस</h1><button onClick={() => supabase.auth.signOut()}>बाहेर पडा</button></header>
    {error && <p className="error">{error}</p>}
    {notice && <p className="success">{notice}</p>}

    {profile?.role === 'driver' && <>
      <section><h2>🚌 माझी बस</h2><h3>{bus?.bus_name || 'बसची नेमणूक झालेली नाही'}</h3>
        <p>बस क्रमांक: {bus?.registration_no || '—'}</p></section>
      <section><h2>🗺️ माझा मार्ग</h2><h3>{route?.route_name || 'मार्गाची माहिती उपलब्ध नाही'}</h3>
        <p>{route?.details || ''}</p>
        {Array.isArray(route?.stops) && route.stops.map((stop, i) =>
          <p key={i}>📍 {typeof stop === 'string' ? stop : stop.name || stop.stop}</p>)}
      </section>
      <section><h2>👧 विद्यार्थी ({students.length})</h2>
        {students.map(s => <article key={s.id}><b>{s.full_name}</b>
          <p>इयत्ता: {s.class_name}</p><p>थांबा: {s.pickup_stop || '—'}</p></article>)}
      </section>
      <section><h2>बस फेरी व्यवस्थापन</h2>
        {trip ? <button className="stop" onClick={endTrip}>बस फेरी समाप्त करा</button>
          : <button onClick={startTrip} disabled={!bus}>बस फेरी सुरू करा</button>}
      </section>
    </>}

    {profile?.role === 'admin' && <>
      <section><h2>👋 प्रशासक डॅशबोर्ड</h2><p>आपले स्वागत आहे, {profile.full_name}</p>
        <p>एकूण बसेस: <b>{buses.length}</b>　मार्ग: <b>{routes.length}</b>　विद्यार्थी: <b>{students.length}</b></p>
      </section>

      <section><h2>🚌 बस व्यवस्थापन</h2>
        <form onSubmit={addBus}>
          <input placeholder="बसचे नाव" value={busForm.bus_name} onChange={e => setBusForm({...busForm,bus_name:e.target.value})} required />
          <input placeholder="गाडी क्रमांक" value={busForm.registration_no} onChange={e => setBusForm({...busForm,registration_no:e.target.value})} required />
          <label>चालक निवडा</label>
          <select value={busForm.driver_user_id} onChange={e => setBusForm({...busForm,driver_user_id:e.target.value})}>
            <option value="">चालक नंतर निवडा</option>
            {drivers.map(d => <option key={d.user_id} value={d.user_id}>{d.full_name}</option>)}
          </select>
          <input type="number" min="1" placeholder="बसची विद्यार्थी क्षमता" value={busForm.capacity} onChange={e => setBusForm({...busForm,capacity:e.target.value})} />
          <button type="submit">+ बस समाविष्ट करा</button>
        </form>
        {buses.map(b => <article key={b.id}><b>{b.bus_name}</b><p>क्रमांक: {b.registration_no} | चालक: {b.driver_name || 'नेमणूक केलेली नाही'} | क्षमता: {b.capacity || '—'}</p></article>)}
      </section>

      <section><h2>🗺️ बस मार्ग व्यवस्थापन</h2>
        <form onSubmit={addRoute}>
          <input placeholder="मार्गाचे नाव" value={routeForm.route_name} onChange={e => setRouteForm({...routeForm,route_name:e.target.value})} required />
          <input placeholder="मार्गाची माहिती" value={routeForm.details} onChange={e => setRouteForm({...routeForm,details:e.target.value})} />
          <label>बस निवडा</label>
          <select value={routeForm.bus_id} onChange={e => setRouteForm({...routeForm,bus_id:e.target.value})}>
            <option value="">बस निवडा</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_name} ({b.registration_no})</option>)}
          </select>
          <input placeholder="थांब्यांची नावे (स्वल्पविरामाने वेगळी लिहा)" value={routeForm.stops} onChange={e => setRouteForm({...routeForm,stops:e.target.value})} />
          <button type="submit">+ मार्ग समाविष्ट करा</button>
        </form>
        {routes.map(r => <article key={r.id}><b>{r.route_name}</b><p>{r.details}</p><p>थांबे: {(r.stops || []).map(x => typeof x === 'string' ? x : x.name || x.stop).join(', ')}</p></article>)}
      </section>

      <section><h2>👧 विद्यार्थी नोंदणी व व्यवस्थापन</h2>
        <form onSubmit={addStudent}>
          <input placeholder="विद्यार्थ्याचे संपूर्ण नाव" value={studentForm.full_name} onChange={e => setStudentForm({...studentForm,full_name:e.target.value})} required />
          <input placeholder="वर्ग (उदा. बालवाडी, एलकेजी, यूकेजी)" value={studentForm.class_name} onChange={e => setStudentForm({...studentForm,class_name:e.target.value})} />
          <label>बस निवडा</label>
          <select value={studentForm.bus_id} onChange={e => setStudentForm({...studentForm,bus_id:e.target.value})} required>
            <option value="">बस निवडा (अनिवार्य)</option>{buses.map(b => <option key={b.id} value={b.id}>{b.bus_name}</option>)}
          </select>
          <input placeholder="पालकांचे पूर्ण नाव" value={studentForm.parent_name} onChange={e => setStudentForm({...studentForm,parent_name:e.target.value})} />
          <input type="tel" maxLength="10" placeholder="पालकांचा भ्रमणध्वनी क्रमांक" value={studentForm.parent_phone} onChange={e => setStudentForm({...studentForm,parent_phone:e.target.value})} />
          <input placeholder="विद्यार्थ्याचा बस थांबा" value={studentForm.pickup_stop} onChange={e => setStudentForm({...studentForm,pickup_stop:e.target.value})} />
          <button type="submit">+ विद्यार्थी नोंदवा</button>
        </form>
        {students.map(s => <article key={s.id}><b>{s.full_name}</b><p>इयत्ता: {s.class_name || '—'} | बस: {buses.find(b => b.id === s.bus_id)?.bus_name || 'नेमणूक केलेली नाही'}</p><p>पालक: {s.parent_name || '—'} | मोबाईल: {s.parent_phone || '—'} | थांबा: {s.pickup_stop || '—'}</p><p>प्रवेश स्थिती: {s.active ? 'प्रवेश सुरू' : 'प्रवेश रद्द'}</p>{s.active && <button type="button" className="stop" onClick={() => cancelStudent(s.id)}>प्रवेश रद्द करा</button>} <button type="button" onClick={() => deleteStudent(s.id)}>नोंद कायमची पुसून टाका</button></article>)}
      </section>
    </>}

    {profile?.role === 'parent' && <section><h2>पालक विभाग</h2><p>आपले स्वागत आहे, {profile.full_name}</p></section>}
    {!profile && <p>वापरकर्त्याची माहिती उपलब्ध नाही.</p>}
  </main>;
}
