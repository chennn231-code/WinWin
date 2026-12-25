// Presence/shape checks only. Never print SMTP credentials or send mail implicitly.
const required=['WINWIN_SMTP_HOST','WINWIN_SMTP_PORT','WINWIN_SMTP_FROM','WINWIN_SMTP_USERNAME','WINWIN_SMTP_PASSWORD','WINWIN_TEST_RECIPIENT'];
const missing=required.filter(k=>!process.env[k]?.trim());
const errors=[];if(process.env.WINWIN_SMTP_PORT&&!/^\d{2,5}$/.test(process.env.WINWIN_SMTP_PORT))errors.push('invalid-port');
for(const name of ['WINWIN_SMTP_FROM','WINWIN_TEST_RECIPIENT'])if(process.env[name]&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(process.env[name]))errors.push('invalid-'+name);
console.log(JSON.stringify({status:missing.length||errors.length?'BLOCKED':'CONFIGURATION_PRESENT',missing,errors,mailSent:false,notes:'Sender-domain verification, approved callback origin and actual inbox receipt require separate evidence; credentials are never printed.'},null,2));if(missing.length||errors.length)process.exitCode=2;
