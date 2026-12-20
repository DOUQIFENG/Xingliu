# 用现有项目测试星流的规则

这个目录可以单独下载和运行，无需安装星流。用 Python 或 Node 选择其一即可。

~~~sh
python3 check_xingliu.py battle damage
python3 check_xingliu.py battle odd_bonus
node check_xingliu.mjs ./battle.mjs damage
node check_xingliu.mjs ./battle.mjs odd_bonus
~~~

两组命令的第一行都应输出 PASS 548。第二行有意使用奇数额外扣血的实现，应报告 100 处差异和非零退出状态。测试按参数顺序调用同步函数，第一个值是生命，第二个值是伤害。

在自己的项目里，把检查脚本放在模块旁，命令参数换成你的模块和函数名。也可以在已有测试中导入 verify，再调用 verify(你的函数)。选择与项目数据相符的参考版本，再把结果用作回归基准。

用 npm run verify:upgrade 可以从隐藏伤害示例重新生成这些文件。记录的设计选择是生命 2、伤害 1 时保留 1 点生命。参考数据含 546 个区间点和 2 个区间外样例。
