import subprocess, sys, os
src, personality, state = sys.argv[1], sys.argv[2], sys.argv[3]
dst = f'/project/assets/nava-motion-{personality}-{state}.webm'
subprocess.run([sys.executable, '-I', '/project/tools/keyframes.py', src, dst], check=True)
size = os.path.getsize(dst)
print(f'{dst} {size} bytes')
