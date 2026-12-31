import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';

let [binary, mode, ...files] = process.argv.slice(2);
let require = createRequire(realpathSync(binary));
let prettier = require('prettier');
let roots = [process.cwd(), import.meta.dirname];
if (process.env.CODECHECKER_PRETTIER_ROOT) {
    roots.push(process.env.CODECHECKER_PRETTIER_ROOT);
}
let check = mode === '--check';
let ignorePath = check ? ['.gitignore', '.prettierignore'].map(path => resolve(path)) : [];
for (let file of files) {
    try {
        let config = await prettier.resolveConfig(file, { editorconfig: true });
        let plugins = (config?.plugins ?? []).map(plugin =>
            plugin === '@prettier/plugin-php' || plugin === 'prettier-plugin-sh'
                ? require.resolve(plugin, { paths: roots })
                : plugin
        );
        let info = await prettier.getFileInfo(file, { plugins, ignorePath, resolveConfig: !check });
        if (!check) {
            process.stdout.write(info.inferredParser ?? '');
            continue;
        }
        if (info.ignored) {
            continue;
        }
        if (!(await prettier.check(readFileSync(file, 'utf8'), { ...config, filepath: file, plugins }))) {
            process.stderr.write(`[warn] ${relative(process.cwd(), file)}\n`);
            process.exitCode ??= 1;
        }
    } catch (error) {
        let message = error instanceof Error ? error.message : String(error);
        process.stderr.write(`[error] ${relative(process.cwd(), file)}: ${message}\n`);
        process.exitCode = 2;
    }
}
