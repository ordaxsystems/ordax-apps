import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source=readFileSync(new URL('../assets/computer_safety.js',import.meta.url),'utf8');

test('Studio has no second computer permission, pause, revocation, or invented activity surface',()=>{
  for(const forbidden of [
    'Owner Dev','full-computer-control','remoteComputerGrants',
    'authorize_remote_computer_grant','revoke_remote_computer_grant',
    'save_computer_access_settings','full_access','computerActivityStatus',
    'takeBackComputerControl','Retomar controle',
  ]) assert.equal(source.includes(forbidden),false,forbidden);
});

test('the removed surface is documented as an intentional boundary',()=>{
  assert.match(source,/active Product account\/device connection/);
  assert.match(source,/Studio intentionally exposes no second local Full Access toggle/);
});
