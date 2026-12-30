# 听小邮差说什么：python3 listen.py [秒]，只听不说
import os,sys,time,glob,select,termios,tty
end=time.time()+float(sys.argv[1] if len(sys.argv)>1 else 20); fd=None
while time.time()<end:
    if fd is None:
        g=glob.glob('/dev/cu.usbmodem*')
        if not g: time.sleep(.3); continue
        try:
            fd=os.open(g[0],os.O_RDWR|os.O_NOCTTY|os.O_NONBLOCK); tty.setraw(fd)
        except (OSError,termios.error): fd=None; time.sleep(.3); continue
    try:
        if select.select([fd],[],[],.5)[0]:
            d=os.read(fd,4096); sys.stdout.write(d.decode('utf8','replace')); sys.stdout.flush()
    except OSError: os.close(fd); fd=None
