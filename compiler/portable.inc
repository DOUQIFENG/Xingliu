    // Frozen observable behavior for an existing Python or JS callable. No
    // source from that other project needs to be pasted here or run here.
    function snapshots(input){
      const r=diagnose(input);
      if(!r.ok)throw Error('先修复源文件中的问题。');
      const tags=new Map();
      const add=(name,args)=>{
        if(!tags.has(name))tags.set(name,new Map());
        tags.get(name).set(key(args),args);
      };
      for(const g of [...r.ast.laws,...r.ast.goals]){
        const d=g.domains||g.args;
        const visit=(i,params)=>{
          if(i===d.length)return add(g.name,params);
          for(let j=d[i][0];j<=d[i][1];j++)visit(i+1,[...params,j]);
        };
        visit(0,[]);
      }
      for(const s of synthesis.facts(r.ast))add(s.name,s.args);
      const model=synthesis.slice({...r.ast,cases:[...r.ast.cases,...r.ast.goals.map(g=>({name:g.name,args:g.vars,t:{line:g.line}}))]});
      return [...tags].map(([name,points])=>({name,params:model.source.get(name).val.params,
        rows:[...points.values()].map(args=>[args,model.call(name,args)])}));
    }
    function portable(spec,lang){
      if(!Array.isArray(spec?.rows)||!spec.rows.length)throw Error('缺少数值行为记录。');
      const rows=key(spec.rows);
      if(lang==='py')return [
        '# -*- coding: utf-8 -*-',
        '# Frozen reference values from Xingliu. Run in your project or import verify.',
        '# python check_xingliu.py module_name function_name',
        'import math',
        'CASES = '+rows,
        '',
        'def verify(function):',
        '    failures = []',
        '    for args, expected in CASES:',
        '        try:',
        '            got = function(*args)',
        '            if type(got) not in (int, float) or not math.isclose(got, expected, rel_tol=0, abs_tol=1e-9):',
        '                failures.append((args, expected, got))',
        '        except Exception as error:',
        '            failures.append((args, expected, str(error)))',
        '    if failures:',
        '        raise AssertionError(f"{len(failures)}/{len(CASES)} mismatches (input, expected, actual): {failures[:5]}")',
        '    return len(CASES)',
        '',
        'if __name__ == "__main__":',
        '    import importlib, sys',
        '    if len(sys.argv) != 3:',
        '        raise SystemExit("Usage: python check_xingliu.py module_name function_name")',
        '    print("PASS", verify(getattr(importlib.import_module(sys.argv[1]), sys.argv[2])))',''
      ].join('\n');
      if(lang==='js')return [
        '// Frozen reference values from Xingliu. Import verify or run in Node.',
        '// node check_xingliu.mjs ./module.mjs functionName',
        'const cases = '+rows+';',
        'export function verify(fn) {',
        '  const failures = [];',
        '  for (const [input, expected] of cases) {',
        '    try {',
        '      const actual = fn(...input);',
        '      if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1e-9) failures.push({ input, expected, actual: String(actual) });',
        '    } catch (error) { failures.push({ input, expected, error: String(error) }); }',
        '  }',
        '  if (failures.length) throw Error(failures.length + "/" + cases.length + " mismatches: " + JSON.stringify(failures.slice(0, 5)));',
        '  return cases.length;',
        '}',
        'if (typeof process !== "undefined" && process.versions?.node && process.argv[1]) {',
        '  const { pathToFileURL } = await import("node:url");',
        '  if (import.meta.url === pathToFileURL(process.argv[1]).href) {',
        '    if (process.argv.length !== 4) throw Error("Usage: node check_xingliu.mjs ./module.mjs functionName");',
        '    const module = await import(pathToFileURL(process.argv[2]).href);',
        '    console.log("PASS", verify(module[process.argv[3]]));',
        '  }',
        '}',''
      ].join('\n');
      if(lang==='json')return JSON.stringify(spec,null,2)+'\n';
      throw Error('选择 py、js 或 json。');
    }
