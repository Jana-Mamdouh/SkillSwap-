'use client';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { AUTH_API, readData, setSession } from '@/lib/api';

export default function AuthForm({register=false}:{register?:boolean}){
 const [name,N]=useState(''),[email,E]=useState(''),[password,P]=useState(''),[confirm,C]=useState('');
 const [busy,B]=useState(false),[error,X]=useState('');
 async function submit(ev:FormEvent<HTMLFormElement>){
  ev.preventDefault(); X('');
  if(register&&password!==confirm){X('Passwords do not match.');return}
  B(true);
  try{
   const data=await readData<{token:string;user:{id:string;name:string;email:string}}>(await fetch(AUTH_API+'/auth/'+(register?'register':'login'),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(register?{name,email,password}:{email,password}),cache:'no-store'}));
   setSession({token:data.token}); location.assign('/explore-skills');
  }catch(e){ X(e instanceof Error?e.message:'Unable to connect. Please try again.'); B(false); }
 }
 return <main className="container auth-container"><div className="auth-wrap">
  <div className="auth-intro"><span className="logo">S</span><h1>Exchange skills.<br/>Grow together.</h1><p>Teach what you know and learn something new. No money required.</p><ul><li>Find a skill partner</li><li>Book and track your learning sessions</li><li>Build your reputation through real exchanges</li></ul></div>
  <section className="card auth-form"><h2>{register?'Create your account':'Welcome back'}</h2><p className="muted">{register?'Join the SkillSwap community.':'Log in to your SkillSwap account.'}</p>
   <form onSubmit={submit}>
    {register&&<label>Your name<input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={e=>N(e.target.value)}/></label>}
    <label>Email address<input required type="email" maxLength={254} autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>E(e.target.value)}/></label>
    <label>Password<input required type="password" minLength={10} maxLength={128} autoComplete={register?'new-password':'current-password'} value={password} onChange={e=>P(e.target.value)}/></label>
    {register&&<><p className="muted">Use at least 10 characters.</p><label>Confirm password<input required type="password" minLength={10} maxLength={128} autoComplete="new-password" value={confirm} onChange={e=>C(e.target.value)}/></label></>}
    {error&&<p role="alert" className="error">{error}</p>}
    <button disabled={busy} type="submit">{busy?'Please wait…':register?'Create account':'Log in'}</button>
   </form>
   <p>{register?'Already have an account?':'New to SkillSwap?'} <Link href={register?'/login':'/register'}>{register?'Log in':'Register'}</Link></p>
  </section>
 </div></main>
}
