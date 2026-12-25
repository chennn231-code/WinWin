// Read-only availability check. No device serial number or user content is collected.
import {spawnSync} from 'node:child_process';
const p=spawnSync('adb',['version'],{stdio:'pipe'});console.log(JSON.stringify({androidUsbToolAvailable:!p.error&&p.status===0,physicalDeviceVerified:false,required:'Device model/OS/browser plus an approved route: Android USB loopback forwarding, or a separately approved HTTPS test origin.'},null,2));
