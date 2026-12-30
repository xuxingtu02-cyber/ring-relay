// 挥手怎么算「想他了」。只管数，不碰戒指，好单独测（waves_test.cpp）。
// 戒指把连着的一阵挥手报一下，两下之间最少隔三秒。
//   一阵、顿一下、又一阵、停住 → 正好报来两下就没了，算。
//   刷牙、炒菜、走路 → 一下接一下停不住，不算。零零散散的单下，不算。
#pragma once
#include <stdint.h>
struct Waves {
  static const uint32_t NEAR = 6000, FRESH = 10000, STILL = 5000;   // 两下离得近；歇够了算重新来；停住多久才信
  volatile uint32_t last = 0; volatile int run = 0; volatile bool close = true, any = false;
  void seen(uint32_t t) { uint32_t gap = t - last; if (!any || gap > FRESH) { run = 1; close = true; } else { run = run + 1; if (gap > NEAR) close = false; } last = t; any = true; }
  bool ready(uint32_t t) { if (!close || run != 2 || (int32_t)(t - last) < (int32_t)STILL) return false; run = 100; return true; }   // 报过一回，歇够了才有下一回
};
