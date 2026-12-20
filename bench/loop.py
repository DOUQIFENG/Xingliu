from time import perf_counter_ns
import sys

def compute(n):
    result = 0
    for i in range(1, n+1):
        result = (result * 31 + i) % 1000003
    return result

n=int(sys.argv[1])
for k in range(40):
    start=perf_counter_ns()
    result=compute(n)
    elapsed=perf_counter_ns()-start
    if k>=15:
        print(result,elapsed)
