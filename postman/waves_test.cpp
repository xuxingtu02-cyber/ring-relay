// c++ -std=c++17 waves_test.cpp -o /tmp/w && /tmp/w
#include "waves.h"
#include <cstdio>
#include <vector>
int bad = 0;
int fires(std::vector<double> at, double end, double *when = nullptr) { Waves w; size_t i = 0; int n = 0; for (uint32_t t = 1000; t < (end + 1) * 1000; t += 50) { while (i < at.size() && t >= (at[i] + 1) * 1000) { w.seen(t); i++; } if (w.ready(t)) { n++; if (when) *when = t / 1000. - 1; } } return n; }
void ok(bool c, const char *m) { printf("%s%s\n", c ? "  " : "✗ ", m); bad += !c; }
int main() {
  double w = 0;
  ok(fires({0, 3}, 60, &w) == 1 && w > 7.9 && w < 8.2, "两阵、停住：算一回，停下五秒就报");
  ok(fires({0, 3, 6}, 60) == 0, "三阵不算，生活里太多");
  ok(fires({0}, 60) == 0, "只一下不算");
  std::vector<double> brush; for (double t = 0; t < 120; t += 3.4) brush.push_back(t); ok(fires(brush, 160) == 0, "刷两分钟牙，一回都不算");
  ok(fires({0, 7, 13, 27}, 60) == 0, "昨晚 19:46 那串散的不算");
  ok(fires({0, 8, 32, 35, 39}, 60) == 0, "昨晚 19:53 那串不算");
  ok(fires({26, 29, 37}, 60, &w) == 1 && w < 35, "昨晚 20:02 她真挥的那回算");
  ok(fires({40.5, 43.5, 52.5, 55.5, 66.5}, 90) == 1, "昨晚 19:59 她挥得快甩出去那阵，也算得着");
  Waves y; y.seen(1000); y.seen(4000); ok(!y.ready(3999), "正数着又来一下，不抢跑");
  ok(fires({0, 3, 30, 33}, 700) == 1, "十分钟里挥两回，只应头一回，第二回也不攒着补报");
  ok(fires({0, 3, 620, 623}, 700) == 2, "隔了十分钟再挥，照样应");
  ok(fires({0, 3, 300, 303, 620, 623}, 700, &w) == 2 && w > 627, "中间没应的那回，不把十分钟重新往后推");
  ok(fires({0, 3, 6, 20, 23}, 60) == 0, "手才停了十几秒，还算忙着");
  ok(fires({0, 15, 20, 23, 28, 31, 35, 39, 43, 47, 51, 54, 59, 63, 67, 71, 77, 77, 80, 84, 87, 91, 94, 97, 100, 103, 111, 115, 131, 135, 141, 145, 149, 159, 213, 259, 263, 271, 291, 295, 306, 310, 320, 328, 348, 357, 364, 367, 371, 377, 394, 397, 403, 407, 410, 429, 434}, 500) <= 1, "七分钟里手没闲着：原来报六回，最多只许报一回");
  Waves z; z.seen(4294967000u); z.seen(4294967000u + 3000); ok(z.ready(4294967000u + 8100), "钟转一圈也不岔");
  puts(bad ? "有没过的" : "全过"); return bad;
}
