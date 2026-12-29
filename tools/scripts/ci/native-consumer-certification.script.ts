#!/usr/bin/env bun
import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildNativeConsumerReceipt } from './native-consumer-certification.service.ts';

const [command, target, directory, ...extra] = process.argv.slice(2);
if (command !== 'emit' || !target || !directory || extra.length) throw new Error('Usage: native-consumer-certification.script.ts emit <target> <evidence-directory>');
const revision = process.env.GITHUB_SHA ?? '';
const receipt = buildNativeConsumerReceipt(resolve(import.meta.dir, '../../..'), directory, revision,
	Number(process.env.GITHUB_RUN_ID), Number(process.env.GITHUB_RUN_ATTEMPT), target);
writeFileSync(join(directory, 'certification.json'), `${JSON.stringify(receipt, null, 2)}\n`, { flag: 'wx' });
