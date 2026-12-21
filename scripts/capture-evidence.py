"""Local or test-deployment evidence. Requires Python playwright + chromium.
Run scripts/e2e-real.mjs first with DEMO_STATE_FILE pointing to a PRIVATE temporary JSON.
Never commit this JSON or login tokens.
"""
import os,json,sys,time,secrets
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parent.parent
out=root/'evidence'/'screenshots';out.mkdir(parents=True,exist_ok=True)
state=json.loads(Path(os.environ['DEMO_STATE_FILE']).read_text())
base=os.environ.get('FRONTEND_URL','http://localhost:3000').rstrip('/')
def goto(page,route):
 page.goto(base+route,wait_until='domcontentloaded',timeout=60000)
 page.wait_for_timeout(1400)
def shot(page,name):
 page.screenshot(path=str(out/(name+'.png')),animations='disabled',full_page=False)
 print('Captured',name,flush=True)
def login(page,user):
 goto(page,'/login')
 page.get_by_label('Email address').fill(user['email'])
 page.get_by_label('Password',exact=True).fill(user['password'])
 page.get_by_role('button',name='Log in',exact=True).click()
 page.wait_for_url('**/explore-skills',timeout=30000)
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH','/usr/bin/chromium'),args=['--no-sandbox','--disable-dev-shm-usage','--single-process','--no-zygote','--disable-gpu'])
 ctx=browser.new_context(viewport={'width':1440,'height':1050}); a=ctx.new_page();b=ctx.new_page()
 goto(a,'/register');shot(a,'auth-register')
 pw='SkillSwap!'+secrets.token_hex(10)
 a.get_by_label('Your name').fill('Browser Test')
 a.get_by_label('Email address').fill('browser.'+secrets.token_hex(6)+'@example.test')
 a.get_by_label('Password',exact=True).fill(pw);a.get_by_label('Confirm password',exact=True).fill(pw)
 a.get_by_role('button',name='Create account',exact=True).click()
 a.wait_for_url('**/explore-skills',timeout=30000)
 assert a.evaluate("JSON.parse(atob(localStorage.token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).name")=='Browser Test'
 print('PASS browser registration form',flush=True)
 a.evaluate("localStorage.clear(); document.cookie='token=; path=/; max-age=0'")
 goto(a,'/login');shot(a,'auth-login')
 login(a,state['alice'])
 def identity(page,name):
  assert page.evaluate("JSON.parse(atob(localStorage.token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).name")==name, 'Wrong browser user'
 identity(a,'Alice')
 poll=[];leader=[]
 a.on('request',lambda r:poll.append(time.monotonic()) if '/skills/recent?' in r.url else None)
 b.on('request',lambda r:leader.append(time.monotonic()) if '/reputation/leaderboard' in r.url else None)
 goto(a,'/explore-skills');goto(b,'/top-mentors');a.wait_for_timeout(12000)
 assert len(poll)>=2 and 3.5<=poll[-1]-poll[-2]<=7.0, 'Explore 5 second polling not observed'
 assert len(leader)>=2 and 8<=leader[-1]-leader[-2]<=13.5, 'Leaderboard 10 second polling not observed'
 shot(a,'person1-explore-short-polling');shot(b,'person6-live-leaderboard');b.close()
 goto(a,'/skills/'+state['skillId']);a.get_by_text('Owner rating:',exact=False).wait_for();shot(a,'person1-ssr-rating-integration')
 goto(a,'/my-matches');shot(a,'person2-matching')
 goto(a,'/exchange-requests');a.get_by_role('button',name='Outgoing',exact=False).click()
 a.get_by_text('accepted',exact=True).first.wait_for(timeout=10000);shot(a,'person2-accepted-request')
 goto(a,'/sessions/'+state['bookingId']);a.get_by_text('completed',exact=False).first.wait_for(timeout=10000);shot(a,'person3-session-details')
 goto(a,'/live-chat?c='+state['conversationId']);a.get_by_text('Ready for our Python session!',exact=False).last.wait_for(timeout=10000);shot(a,'person4-chat')
 goto(a,'/conversations');shot(a,'person4-conversations')
 goto(a,'/learning-dashboard');a.get_by_text('50%',exact=True).first.wait_for(timeout=10000);shot(a,'person5-sse-dashboard')
 goto(a,'/learning-goals/'+state['goalId']);shot(a,'person5-goal-details')
 goto(a,'/submit-review');a.get_by_text('Excellent Python session!',exact=False).first.wait_for(timeout=10000);shot(a,'person6-review')
 login(a,state['bob']);identity(a,'Bob')
 goto(a,'/book-session');shot(a,'person3-availability')
 goto(a,'/reputation-profile');a.get_by_text('15 points',exact=True).first.wait_for(timeout=10000);shot(a,'person6-reputation')
 browser.close()
 print('BROWSER CHECKS PASSED: 5-second short polling, 10-second leaderboard polling; register/login and authenticated data-bearing screenshots captured.',flush=True)
