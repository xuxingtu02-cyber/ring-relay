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
  ok(fires({0, 3, 30, 33}, 60) == 2, "隔开的两回算两回");
  Waves z; z.seen(4294967000u); z.seen(4294967000u + 3000); ok(z.ready(4294967000u + 8100), "钟转一圈也不岔");
  puts(bad ? "有没过的" : "全过"); return bad;
}
