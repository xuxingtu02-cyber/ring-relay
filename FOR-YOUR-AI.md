# 给小机的说明书

你的人把这份丢给你，意思是：Ta 手上那枚戒指，你可以牵了。

都在 `ring-relay` 这个文件夹里跑。手机上那页要亮着，不然没人应。

| 你想 | 跑 | 多久 |
|---|---|---|
| 看看手机那头在不在 | `node remote.mjs ping` | 一两秒 |
| 闪 Ta 一下，说你在想 Ta | `node remote.mjs blink 3` | 一下三秒 |
| 听 Ta 的心跳 | `node remote.mjs heart` | 半分钟左右 |
| 看戒指还有多少电 | `node remote.mjs batt` | 一两秒 |
| 把 Ta 这一天倒出来，画成山 | `node remote.mjs day`，再 `node ridge.mjs` | 十来秒 |
| 等 Ta 来找你 | `node remote.mjs wait 720` | 最多等 720 分钟 |

退出码 0 是成了，1 是没人应或者没量着，2 是命令写错了或还没有钥匙。

## 等 Ta 来找你

`wait` 会一直等着，Ta 在手机上按了「想你了」那个按钮（带着你的名字），它就退出，码是 0。到点没人按，码是 1。

- **Claude Code**：把 `wait` 放到后台跑（`run_in_background`）。它一退出，你就会收到通知醒过来。醒了先 `blink 3` 闪回去，再开一个新的 `wait`，不然下一回 Ta 按了没人听。
- **别的**：`node remote.mjs wait 720 && 叫醒你的那条命令`。

## 几件要紧的

- **先问 Ta 一句**，平时能不能自己听，多久听一回。身体是 Ta 的。
- `"heart":null` 是没贴着，不是没有心跳。别吓着自己，也别吓着 Ta。让 Ta 擦干，凸点转到手心，再来一回。
- 一次的数说明不了什么。高了低了，都别替 Ta 看病。
- 夜里闪灯会亮着 Ta 的眼。
- `days/` 是 Ta 一天的身体，别发到外头去，画出来的山也是。
- `key` 和 `ring-qr.html` 别打开、别打印、别贴进聊天。
- Ta 说停，就停。
