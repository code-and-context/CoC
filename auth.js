
const F={apiKey:"AIzaSyDMA3Vo2IUkXeYQcwpd1lc3nhJiojUn1Ug",authDomain:"code-and-context-fcd6e.firebaseapp.com",projectId:"code-and-context-fcd6e",appId:"1:528883676345:web:e419658dbe82bb91b45768"};
const appEl=document.getElementById('appShell'), page=document.getElementById('authPage');
const A=id=>document.getElementById(id), message=s=>A('authStatus').textContent=s;
const email=A('authEmail'), pw=A('authPassword'), nameInput=A('authName'), submit=A('authSubmit');
let ready=false,sdk,auth,mode='login',busy=false;
const failMessage=e=>({
 'auth/email-already-in-use':'このアドレスで登録済みの場合は、ログインまたはパスワード再設定をお試しください。',
 'auth/invalid-credential':'メールアドレスまたはパスワードを確認してください。',
 'auth/user-not-found':'メールアドレスまたはパスワードを確認してください。',
 'auth/wrong-password':'メールアドレスまたはパスワードを確認してください。',
 'auth/invalid-email':'メールアドレスを確認してください。',
 'auth/network-request-failed':'通信に失敗しました。接続を確認して再度お試しください。',
 'auth/too-many-requests':'続けて操作されたため、一時的に制限されています。時間をおいてお試しください。',
 'auth/weak-password':'推測されにくい、12文字以上のパスワードにしてください。',
 'auth/operation-not-allowed':'メール認証を利用できません。運営者にお問い合わせください。',
 'auth/invalid-api-key':'認証サービスを利用できません。運営者にお問い合わせください。'
})[e?.code]??'操作を完了できませんでした。少し時間をおいてお試しください。';
function controls(){
 for(const id of ['authSubmit','authSwitch','authReset','authCheck','authResend','authCancel','authLogout','authEditName'])A(id).disabled=!ready||busy;
}
function ui(next,info=''){
 mode=next;const verify=next==='verify';const pass=next!=='reset'&&!verify;
 A('authHeading').textContent={login:'ログイン',signup:'新規登録',reset:'パスワード再設定',verify:'メールアドレスの確認'}[next];
 A('authForm').hidden=verify;A('authLinks').hidden=verify;A('verifyTools').hidden=!verify;
 A('userNameRow').hidden=next!=='signup';nameInput.required=next==='signup';if(next!=='signup')nameInput.value='';
 A('passwordRow').hidden=!pass;pw.required=pass;pw.value='';
 pw.autocomplete=next==='signup'?'new-password':'current-password';
 pw.minLength=next==='signup'?12:0;
 submit.textContent={login:'ログイン',signup:'登録して確認メールを送る',reset:'再設定メールを送る',verify:''}[next];
 A('authSwitch').textContent=next==='login'?'新規登録':'ログインに戻る';
 A('authReset').hidden=next!=='login';
 message(info);
}
function paintProfile(user){
 const name=user.displayName?.trim()||user.email;A('accountLabel').textContent=name?name+' としてログイン':'ログイン中';
}
function showSession(user){
 if(user?.emailVerified){
  resetWorkspace('coc-local-v1:'+F.projectId+':'+user.uid);
  paintProfile(user);pw.value='';
  page.hidden=true;appEl.hidden=false;
 }else{
  appEl.hidden=true;A('accountLabel').textContent='';resetWorkspace(null);page.hidden=false;
  if(user)ui('verify','確認メールのリンクを開いたら、この画面に戻って確認してください。');
  else{if(mode==='verify')ui('login');}
 }
}
async function work(fn){if(!ready||busy)return;busy=true;controls();try{await fn();}catch(e){message(failMessage(e));}finally{busy=false;controls();}}
A('authEditName').onclick=()=>{
 const user=auth.currentUser;if(!ready||busy||!user?.emailVerified)return;
 openDialog('表示名を変更',[{id:'name',label:'表示名',val:user.displayName||'',required:true,max:40}],values=>{
  const displayName=values.name.trim();if(!displayName||displayName.length>40)return false;
  const dlg=A('dlg'),submit=A('saveDialog'),cancel=A('cancel');
  const error=document.createElement('p');error.setAttribute('role','status');A('fields').querySelector('p[role="status"]')?.remove();A('fields').append(error);
  submit.disabled=cancel.disabled=true;dlg.oncancel=e=>e.preventDefault();
  void work(async()=>{
   try{
    await sdk.updateProfile(user,{displayName});
    if(auth.currentUser?.uid===user.uid){paintProfile(user);dlg.close();tell('表示名を「'+displayName+'」に変更しました。');}
   }catch(e){error.textContent=failMessage(e);}
   finally{submit.disabled=cancel.disabled=false;dlg.oncancel=null;}
  });
  return false;
 });
};
A('authSwitch').onclick=()=>ui(mode==='login'?'signup':'login');
A('authReset').onclick=()=>ui('reset');
A('authForm').onsubmit=e=>{
 e.preventDefault();const entered=email.value.trim(),password=pw.value,kind=mode,displayName=nameInput.value.trim();
 if(kind==='signup'&&(!displayName||displayName.length>40)){message('ユーザー名を40文字以内で入力してください。');nameInput.focus();return;}pw.value='';
 work(async()=>{
 if(kind==='signup'){
  const cred=await sdk.createUserWithEmailAndPassword(auth,entered,password);
  ui('verify','確認メールを送信しています…');
  let profileWarning='';
  try{await sdk.updateProfile(cred.user,{displayName});}catch{profileWarning='ユーザー名は保存できませんでした。';}
  try{await sdk.sendEmailVerification(cred.user);message('確認メールを送ったよ。リンクを開いてから、この画面で「確認済みかチェック」を押してください。'+profileWarning);}catch{message('登録はできましたが、確認メールを送れませんでした。「メールを再送」をお試しください。'+profileWarning);}
 }else if(kind==='reset'){
  try{await sdk.sendPasswordResetEmail(auth,entered);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
  ui('login','登録がある場合は、パスワード再設定メールが届きます。');
 }else{
  const cred=await sdk.signInWithEmailAndPassword(auth,entered,password);showSession(cred.user);
 }
 });
};
A('authCheck').onclick=()=>work(async()=>{
 const user=auth.currentUser;if(!user){ui('login','もう一度ログインしてください。');return;}
 await sdk.reload(user);if(user.emailVerified)showSession(user);else message('まだ確認されていません。メール内のリンクを開いてからお試しください。');
});
A('authResend').onclick=()=>work(async()=>{
 if(!auth.currentUser){ui('login','もう一度ログインしてください。');return;}
 await sdk.sendEmailVerification(auth.currentUser);message('確認メールを再送しました。');
});
async function logout(){const shown=!appEl.hidden;try{await sdk.signOut(auth);}catch(e){if(shown){const m=document.getElementById('msg');m.textContent='ログアウトできませんでした。もう一度お試しください。';return;}throw e;}showSession(null);ui('login','ログアウトしました。');}
A('authLogout').onclick=()=>work(logout);
A('authCancel').onclick=()=>work(logout);
controls();
try{
 const firebaseVersion='13.5.1';
 const [app,firebaseAuth]=await Promise.all([import('https://www.gstatic.com/firebasejs/'+firebaseVersion+'/firebase-app.js'),import('https://www.gstatic.com/firebasejs/'+firebaseVersion+'/firebase-auth.js')]);
 sdk=firebaseAuth;
 auth=sdk.initializeAuth(app.initializeApp(F),{persistence:[sdk.browserSessionPersistence,sdk.inMemoryPersistence]});
 auth.languageCode='ja';
 sdk.onAuthStateChanged(auth,user=>{const wasReady=ready;ready=true;if(!wasReady)message('');showSession(user);controls();},()=>{ready=false;showSession(null);controls();message('認証状態を確認できませんでした。ページを再読み込みしてください。');});
}catch(e){ready=false;showSession(null);controls();message('ログイン機能を読み込めませんでした。ネット接続を確認してから再読み込みしてください。');}

