#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { accessSync, constants, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const BIN_DIR = path.join(ROOT_DIR, 'node_modules', '.bin');
const IS_WINDOWS = process.platform === 'win32';

// biome-ignore lint/style/noProcessEnv: 查找可执行文件必须读 PATH 等环境变量
const ENV = process.env;
const PATHEXT = (ENV.PATHEXT ?? '.COM;.EXE;.BAT;.CMD')
	.split(';')
	.map((extension) => extension.trim().toLowerCase())
	.filter((extension) => extension.length > 0);
const WIN_EXTENSIONS = IS_WINDOWS ? PATHEXT : [''];

const QUOTED = /^"(.*)"$/;
const CMD_META = /[\s"&|<>()^]/;
const BATCH_FILE = /\.(?:cmd|bat)$/i;

interface Task {
	/** 名称*/
	readonly name: string;
	/** 可执行文件名 */
	readonly command: string;
	/** 参数列表 */
	readonly args: readonly string[];
}

const TASKS: readonly Task[] = [
	{ name: 'Husky', command: 'husky', args: [] },
	{ name: 'CodeGraph', command: 'codegraph', args: ['init', '--yes'] },
];

const log = (message: string): void => {
	console.error(`[prepare] ${message}`);
};

function isFile(target: string): boolean {
	try {
		return statSync(target).isFile();
	} catch {
		return false;
	}
}

function isExecutable(target: string): boolean {
	if (!isFile(target)) return false;
	if (IS_WINDOWS) return true;
	try {
		accessSync(target, constants.X_OK);
		return true;
	} catch {
		return false;
	}
}

/** 在 `node_modules/.bin` 中查找 */
function findInBin(name: string): string | undefined {
	let entries: string[];
	try {
		entries = readdirSync(BIN_DIR);
	} catch {
		return undefined;
	}

	for (const extension of WIN_EXTENSIONS) {
		// Windows 上生成的大小写不固定，统一按小写比较
		const wanted = `${name}${extension}`.toLowerCase();
		const entry = entries.find((candidate) => candidate.toLowerCase() === wanted);
		if (entry === undefined) continue;

		const target = path.join(BIN_DIR, entry);
		if (isExecutable(target)) return target;
	}

	return undefined;
}

/** 在 PATH 环境变量中查找 */
function findInPath(name: string): string | undefined {
	const pathValue = ENV.PATH ?? ENV.Path ?? '';

	for (const dir of pathValue.split(path.delimiter)) {
		if (dir.length === 0) continue;
		for (const extension of WIN_EXTENSIONS) {
			// Windows 的 PATH 条目可能带引号
			const candidate = path.join(dir.replace(QUOTED, '$1'), `${name}${extension}`);
			if (isExecutable(candidate)) return candidate;
		}
	}

	return undefined;
}

function findExecutable(name: string): string | undefined {
	return findInBin(name) ?? findInPath(name);
}

/** cmd.exe 里空格与元字符都要自行加引号 */
function quoteForCmd(value: string): string {
	return CMD_META.test(value) ? `"${value}"` : value;
}

function spawn(executable: string, args: readonly string[]): ReturnType<typeof spawnSync> {
	// .cmd/.bat 只能由 cmd.exe 解释执行，参数需自行拼成命令行
	if (!(IS_WINDOWS && BATCH_FILE.test(executable))) {
		return spawnSync(executable, args, { cwd: ROOT_DIR, stdio: 'inherit' });
	}

	const line = [executable, ...args].map(quoteForCmd).join(' ');
	return spawnSync(ENV.ComSpec ?? 'cmd.exe', ['/d', '/s', '/c', `"${line}"`], {
		cwd: ROOT_DIR,
		stdio: 'inherit',
		windowsVerbatimArguments: true,
	});
}

function runTask(task: Task) {
	const executable = findExecutable(task.command);
	if (executable === undefined) {
		log(`未找到 ${task.name}，跳过`);
		return;
	}

	log(task.name);
	const result = spawn(executable, task.args);

	if (result.error) throw new Error(`无法执行 ${task.name}：${result.error.message}`);
	if (result.status !== 0) {
		const reason =
			result.signal === null ? `退出码 ${String(result.status)}` : `被信号 ${result.signal} 终止`;
		throw new Error(`${task.name} 失败（${reason}）`);
	}
}

function main() {
	for (const task of TASKS) runTask(task);
}

try {
	main();
} catch (error) {
	log(error instanceof Error ? error.message : String(error));
	process.exitCode = 1;
}
