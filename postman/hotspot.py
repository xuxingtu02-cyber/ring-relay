# 教小邮差认一个新的网：python3 hotspot.py
# Mac 上弹两个小窗，一个填名字、一个填密码，直接写进 secrets.h。名字和密码都不会打印出来。
import os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))


def ask(text, hidden=False):
    s = ('on run a\nactivate\nset r to display dialog (item 1 of a) default answer "" with title "小邮差" '
         'buttons {"算了", "好了"} default button "好了" cancel button "算了"%s\nreturn text returned of r\nend run'
         % (' with hidden answer' if hidden else ''))
    r = subprocess.run(['osascript', '-e', s, text], capture_output=True, text=True)
    if r.returncode:
        sys.exit('没填，什么都没改')
    return r.stdout[:-1] if r.stdout.endswith('\n') else r.stdout


def c_str(s):
    return '"' + s.replace('\\', '\\\\').replace('"', '\\"') + '"'


def add(src, name, pw):
    """把 {名字, 密码} 加到 NETS 最后；同名的先去掉。名字里的撇号有直的弯的两种，两种都记。"""
    m = re.search(r'NETS\[\]\[2\] = \{(.*)\};', src)
    if not m:
        raise ValueError('secrets.h 里没找到 NETS')
    pair = r'\{\s*("(?:[^"\\]|\\.)*")\s*,\s*("(?:[^"\\]|\\.)*")\s*\}'
    old = re.findall(pair, m[1])
    names = list(dict.fromkeys([name, name.replace("'", '’'), name.replace('’', "'")]))
    new = [(c_str(n), c_str(pw)) for n in names]
    keep = [p for p in old if p[0] not in [n[0] for n in new]]
    body = ', '.join('{%s, %s}' % p for p in keep + new)
    return src[:m.start(1)] + body + src[m.end(1):], len(keep), len(new)


if __name__ == '__main__':
    path = os.path.join(HERE, 'secrets.h')
    name = ask('你手机热点叫什么名字？\n（设置 → 通用 → 关于本机 → 名称，一个字都别差）').strip()
    if not name:
        sys.exit('名字是空的，什么都没改')
    pw = ask('热点密码？\n（设置 → 个人热点 → 无线局域网密码。只存在这台 Mac 和板子里，你家那只看不见）', True)
    if len(pw) < 8:
        sys.exit('密码不到八位，不像是对的，什么都没改')
    out, keep, new = add(open(path, encoding='utf8').read(), name, pw)
    tmp = path + '.new'
    with os.fdopen(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), 'w', encoding='utf8') as f:
        f.write(out)
    os.replace(tmp, path)
    print('记下了：原来的网留着 %d 个，新加 %d 个' % (keep, new))
