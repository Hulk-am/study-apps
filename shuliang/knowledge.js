window.QUANT_KNOWLEDGE = {
  '倍数': {
    title: '倍数',
    intro: '三量关系、比例关系、余数三类倍数关系。',
    cores: [
      {
        index: '核心 1',
        title: '三量关系求 A',
        formula: 'A = B × C',
        items: [
          'W = PT，S = VT',
          'S和 = 中间项 × n',
          'S△ = 底 × h ÷ 2'
        ]
      },
      {
        index: '核心 2',
        title: '比例关系',
        formula: 'A / B = m / n',
        items: [
          'A 是 m 的倍数',
          'B 是 n 的倍数',
          'A + B 是 m + n 的倍数'
        ]
      },
      {
        index: '核心 3',
        title: '余数',
        formula: '总 = an + b',
        items: [
          '总 - b 是 a 的倍数',
          '例如：总 = 5n + 3，则总 - 3 是 5 的倍数'
        ]
      }
    ],
    models: []
  },
  '盐水': {
    title: '盐水',
    intro: '混合值模型：先找分母，再用线段法或十字交叉。',
    cores: [
      {
        index: '核心 1',
        title: '混合值的整体形式',
        formula: 'A / B = (A₁ + A₂) / (B₁ + B₂)',
        items: []
      },
      {
        index: '核心 2',
        title: '混合值反映分母比例',
        items: [
          '先看混合值的分母，再对应各分量的量'
        ]
      },
      {
        index: '核心 3',
        title: '线段法与十字交叉',
        items: [
          '线段法：距离与量成反比'
        ]
      }
    ],
    models: [
      {
        title: '溶液型',
        desc: '混合浓度 → 溶液之比'
      },
      {
        title: 'R 型',
        desc: '混合 R → 基期之比',
        tip: '注意问题是现期比例还是基期比例'
      },
      {
        title: '平均数型',
        desc: '混合平均数 → 分母之比',
        items: [
          '资料：城乡人均可支配收入混合',
          '数量：平均分混合求人数比'
        ]
      },
      {
        title: '比重型',
        desc: '混合比重 → 总量之比',
        items: [
          '资料：城镇化率混合',
          '数量：利润率混合'
        ]
      },
      {
        title: '其他（拓）',
        desc: '拓展题型',
        items: [
          '速度混合',
          '容斥混合'
        ]
      }
    ]
  }
};
