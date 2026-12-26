'use strict';
// Synthetic ranges exercise the converter and native reader without a download.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
assert(process.env.SWI_NODE_ROOT);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(),'city-'));
try {
  const csv = path.join(tmp,'city.csv'), index = path.join(tmp,'city.bin');
  fs.writeFileSync(csv,[
    '1.0.0.0,1.0.0.255,EU,SE,Example,Göteborg,0,0',
    '10.0.0.0,10.255.255.255,EU,SE,Example,Private,0,0',
    '2001:db8::,2001:db8::ffff,EU,FR,Example,Paris,0,0'
  ].join('\n'));
  execFileSync('python3',[path.resolve(__dirname,'../../tools/build-city-index.py'),csv,index]);
  const goal = [
    'use_module(prolog/web_prolog/node_city)',
    'forall(member(P,[ip(1,0,0,0),ip(1,0,0,255)]),request_location([peer(P)],json{city:"Göteborg",country:"SE"}))',
    'request_location([peer(ip(8193,3512,0,0,0,0,0,1))],json{city:"Paris",country:"FR"})',
    'forall(member(P,[ip(10,0,0,1),ip(127,0,0,1),ip(1,0,1,1)]),request_location([peer(P)],json{}))',
    'unsetenv(\'WP_ACTIVITY_CITY_INDEX\')',
    'request_location([peer(ip(1,0,0,1))],json{})'
  ].join(',');
  execFileSync('swipl',['-q','-f','none','-g',goal,'-t','halt'],{
    cwd:process.env.SWI_NODE_ROOT, env:{PATH:process.env.PATH,WP_ACTIVITY_CITY_INDEX:index}
  });
  console.log('PASS IPv4 boundaries, IPv6, UTF-8, private, missing and disabled city lookup');
} finally { fs.rmSync(tmp,{recursive:true,force:true}); }
