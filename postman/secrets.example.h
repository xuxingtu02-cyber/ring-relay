// 抄一份叫 secrets.h，填上。只认 2.4G 的 Wi-Fi；iPhone 热点要打开「最大兼容性」。
static const char *NETS[][2] = {{"家里的 Wi-Fi", "密码"}, {"手机热点", "密码"}};
#define RING_NAME "R08_XXXX"   // 手机蓝牙里看见的那个名字
#define RING_KEY "上一层 key 文件里那一串"
#define TZ_HOURS 8   // 你在东几区；西边写负的
#define WAVE_BUTTON true   // 挥两阵手当「想他了」；老是认错就写 false
#define WAVE_REST_MIN 10   // 应过一回，歇几分钟再应
#define NIGHT_DARK false   // 夜里怕晃眼就写 true
