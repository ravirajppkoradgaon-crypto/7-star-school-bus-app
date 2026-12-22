import { useEffect, useState } from 'react';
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
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) =>
      setSession(data.session)
    );

    const { data } = supabase.auth.onAuthStateChange(
      (_, session) => setSession(session)
    );

    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (session) loadData();
    else setProfile(null);
  }, [session]);

  async function loadData() {
    setError('');

    const { data: p, error: pe } = await supabase
      .from('sb_profiles')
      .select('*')
      .eq('user_id', session.user.id)
      .maybeSingle();

    if (pe) return setError(pe.message);
    setProfile(p);

    if (p?.role === 'driver') {
      const { data: b, error: be } = await supabase
        .from('sb_buses')
        .select('*')
        .eq('driver_user_id', session.user.id)
        .maybeSingle();

      if (be) return setError(be.message);
      setBus(b);

      if (b) {
        const [r, s, t] = await Promise.all([
          supabase.from('sb_routes').select('*').eq('bus_id', b.id),
          supabase.from('sb_students').select('*')
            .eq('bus_id', b.id).eq('active', true),
          supabase.from('sb_trips').select('*')
            .eq('bus_id', b.id)
            .eq('driver_user_id', session.user.id)
            .is('ended_at', null)
            .limit(1)
        ]);

        if (r.error || s.error || t.error) {
          return setError(
            r.error?.message || s.error?.message || t.error?.message
          );
        }

        setRoute(r.data?.[0] || null);
        setStudents(s.data || []);
        setTrip(t.data?.[0] || null);
      }
    }
  }

  async function login(e) {
    e.preventDefault();
    setError('');

    const { error } = await supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) setError(error.message);
  }

  async function startTrip() {
    const { data, error } = await supabase
      .from('sb_trips')
      .insert({
        bus_id: bus.id,
        driver_user_id: session.user.id,
        started_at: new Date().toISOString(),
        status: 'started'
      })
      .select()
      .single();

    if (error) setError(error.message);
    else setTrip(data);
  }

  async function endTrip() {
    const { error } = await supabase
      .from('sb_trips')
      .update({
        ended_at: new Date().toISOString(),
        status: 'completed'
      })
      .eq('id', trip.id);

    if (error) setError(error.message);
    else setTrip(null);
  }

  if (!session) {
    return (
      <div className="login">
        <h1>⭐ 7 Star Preschool</h1>
        <h2>School Bus App</h2>
        <form onSubmit={login}>
          <input
            type="email"
            placeholder="ईमेल"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
          />
          <input
            type="password"
            placeholder="पासवर्ड"
            value={password}
            onChange={e => setPassword(e.target.value)}
            required
          />
          <button>लॉगिन करा</button>
        </form>
        {error && <p className="error">{error}</p>}
      </div>
    );
  }

  return (
    <main>
      <header>
        <h1>⭐ 7 Star Preschool</h1>
        <button onClick={() => supabase.auth.signOut()}>
          Logout
        </button>
      </header>

      {error && <p className="error">{error}</p>}

      {profile?.role === 'driver' && (
        <>
          <section>
            <h2>🚌 माझी बस</h2>
            <h3>{bus?.bus_name || 'बस जोडलेली नाही'}</h3>
            <p>गाडी क्रमांक: {bus?.registration_no || '—'}</p>
          </section>

          <section>
            <h2>🗺️ माझा मार्ग</h2>
            <h3>{route?.route_name || 'मार्ग उपलब्ध नाही'}</h3>
            <p>{route?.details || ''}</p>
            {Array.isArray(route?.stops) &&
              route.stops.map((stop, i) => (
                <p key={i}>📍 {typeof stop === 'string' ? stop : stop.name || stop.stop}</p>
              ))}
          </section>

          <section>
            <h2>👧 विद्यार्थी ({students.length})</h2>
            {students.map(s => (
              <article key={s.id}>
                <b>{s.full_name}</b>
                <p>वर्ग: {s.class_name}</p>
                <p>थांबा: {s.pickup_stop || '—'}</p>
              </article>
            ))}
          </section>

          <section>
            <h2>फेरी व्यवस्थापन</h2>
            {trip ? (
              <button className="stop" onClick={endTrip}>
                फेरी संपवा
              </button>
            ) : (
              <button onClick={startTrip} disabled={!bus}>
                फेरी सुरू करा
              </button>
            )}
          </section>
        </>
      )}

      {profile?.role === 'admin' && (
        <section>
          <h2>ॲडमिन डॅशबोर्ड</h2>
          <p>स्वागत आहे, {profile.full_name}</p>
        </section>
      )}

      {profile?.role === 'parent' && (
        <section>
          <h2>पालक डॅशबोर्ड</h2>
          <p>स्वागत आहे, {profile.full_name}</p>
        </section>
      )}

      {!profile && <p>प्रोफाइल माहिती उपलब्ध नाही.</p>}
    </main>
  );
}
