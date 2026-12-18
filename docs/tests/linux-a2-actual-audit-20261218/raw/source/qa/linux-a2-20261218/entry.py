"""Outer owned envelope for the complete fixed phase, including verifier awaits."""
import sys
from controller import plan,command,QA
if __name__=="__main__":
 assert sys.platform=="linux" and len(sys.argv)==2 and sys.argv[1]in ["setup","package","trace"]
 command("phase-"+sys.argv[1],[sys.executable,"-B",str(QA/"qa/linux-a2-20261218/controller.py"),sys.argv[1]],plan(),QA)
