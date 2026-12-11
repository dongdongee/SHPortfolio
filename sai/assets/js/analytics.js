/* *********************************
 * Analytics Common
 * ********************************* */

/** Analytics 데이터 경로 */
const ANALYTICS_DATA_URL = '/sai/assets/data/dataList.json';

/**
 * 서울 기준 오늘 날짜 반환
 *
 * @returns {string} YYYY-MM-DD
 */
function getToday() {
    return new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());
}

/**
 * 기준 날짜에서 지정한 일수만큼 이동
 *
 * @param {string} date - YYYY-MM-DD
 * @param {number} days - 이동할 일수
 * @returns {string} YYYY-MM-DD
 */
function shiftDate(date, days) {
    const result = new Date(`${date}T00:00:00Z`);

    result.setUTCDate(result.getUTCDate() + days);

    return result.toISOString().slice(0, 10);
}


/* *********************************
 * Analytics Calendar
 * ********************************* */

/**
 * Analytics 캘린더 초기화
 *
 * @description
 * - JSON 데이터 요청
 * - Flatpickr 초기화
 * - 선택일 포함 최근 7일 데이터 추출
 * - 날짜 변경 시 render 콜백 실행
 *
 * @param {Function} render - 날짜 변경 시 실행할 함수
 * @returns {Promise<Object|null>} Flatpickr 인스턴스
 */
async function initAnalyticsCalendar(render) {
    const calendar = document.querySelector('.sai-datepicker__date');
    const dateTrigger = document.querySelector('.sai-datepicker__trigger');
    const dateText = document.querySelector('.sai-datepicker__text');
    const periodEl = document.querySelector('.sai-datepicker__period');

    if (!calendar || !dateTrigger) return null;

    // Flatpickr 라이브러리 로드 확인
    if (typeof flatpickr === 'undefined') {
        throw new Error('Flatpickr 라이브러리가 로드되지 않았습니다.');
    }

    // 1. JSON 데이터 요청
    const response = await fetch(ANALYTICS_DATA_URL);

    if (!response.ok) {
        throw new Error(
            `Analytics 데이터 요청 실패 (${response.status})`
        );
    }

    const { daily, logs = [] } = await response.json();

    // 2. 날짜 오름차순 정렬
    const days = [...daily].sort(
        (a, b) => a.date.localeCompare(b.date)
    );

    if (!days.length) return null;

    // 날짜별 데이터 검색을 위한 Map
    const daysByDate = new Map(
        days.map(day => [day.date, day])
    );

    // 3. 선택 가능한 날짜 범위
    const minDate = days[0].date;
    const maxDate = days[days.length - 1].date;
    const today = getToday();

    // 오늘이 JSON 범위를 벗어나면 가장 가까운 날짜 선택
    const initialDate =
        today < minDate ? minDate :
        today > maxDate ? maxDate :
        today;

    /**
     * 선택일 기준 데이터 계산 및 화면 갱신
     *
     * @param {string} endDate - YYYY-MM-DD
     * @returns {void}
     */
    function update(endDate) {
        if (!endDate) return;

        // 4. 선택일 포함 최근 7일
        const startDate = shiftDate(endDate, -6);

        // 5. 증감률 비교 기준일 (기존 동작 유지)
        const previousDate = shiftDate(endDate, -6);

        // 최근 7일 데이터
        const currentDays = days.filter(
            ({ date }) =>
                date >= startDate && date <= endDate
        );

        // 선택일 하루 데이터
        const currentDay = daysByDate.get(endDate) ?? null;

        // 비교 기준일 데이터
        const previousDay = daysByDate.get(previousDate) ?? null;

        // 6. 선택 날짜 표시
        if (dateText) {
            dateText.textContent = endDate;
        }

        // 7. 조회 기간 표시
        if (periodEl) {
            periodEl.textContent = `${startDate} ~ ${endDate}`;
        }

        // 8. Analytics 화면 갱신
        render({
            startDate,
            endDate,
            currentDays,
            currentDay,
            previousDay,
            logs,
            canCompare:
                currentDay !== null &&
                previousDay !== null
        });
    }

    // 9. Flatpickr 초기화
    const picker = flatpickr(calendar, {
        locale: 'ko',
        dateFormat: 'Y-m-d',

        defaultDate: initialDate,
        minDate,
        maxDate,

        disableMobile: true,
        clickOpens: false,

        positionElement: dateTrigger,
        position: 'below left',

        monthSelectorType: 'static',

        onChange(selectedDates, dateStr) {
            update(dateStr);
        },
        onOpen: (selectedDates, dateStr, instance) => {
            window.addEventListener('scroll', closeOnScroll, true);

            function closeOnScroll(e) {
                if (instance.calendarContainer.contains(e.target)) return;

                instance.close();
            }

            instance._closeOnScroll = closeOnScroll;
        },

        onClose: (selectedDates, dateStr, instance) => {
            window.removeEventListener(
                'scroll',
                instance._closeOnScroll,
                true
            );
        }
    });

    // 10. 버튼 클릭 시 달력 열기
    dateTrigger.addEventListener('click', () => {
        picker.open();
    });

    // 11. 초기 날짜 데이터 표시
    update(initialDate);

    return picker;
}


/* *********************************
 * Analytics Usage KPI
 * ********************************* */

/**
 * Analytics Usage KPI 클래스
 *
 * @description
 * - 선택일 포함 최근 7일 KPI 집계
 * - 선택일과 비교 기준일의 증감률 계산
 * - 공통 SaiMiniChart 클래스 호출
 */
class AnalyticsUsageKpi {
    /**
     * @param {HTMLElement} section - Usage KPI 영역
     */
    constructor(section) {
        this.section = section;
    }

    /**
     * 기간별 KPI 지표 집계
     *
     * @param {Array<Object>} days - 일별 데이터 배열
     * @returns {Object} 집계된 KPI 값
     */
    getMetrics(days) {
        const totals = days.reduce((result, day) => {
            result.requests += day.requests?.total ?? 0;
            result.tokens += day.tokens?.total ?? 0;
            result.success += day.requests?.success ?? 0;

            result.responseTimeSumMs +=
                day.status?.responseTimeSumMs ?? 0;

            result.responseCount +=
                day.status?.requestCount ?? 0;

            return result;
        }, {
            requests: 0,
            tokens: 0,
            success: 0,
            responseTimeSumMs: 0,
            responseCount: 0
        });

        return {
            requests: totals.requests,
            tokens: totals.tokens,

            responseTime: totals.responseCount > 0
                ? totals.responseTimeSumMs / totals.responseCount / 1000
                : null,

            successRate: totals.requests > 0
                ? totals.success / totals.requests * 100
                : null
        };
    }

    /**
     * 하루의 KPI 지표값 반환
     *
     * @param {Object|null} day - 하루 데이터
     * @param {string} metric - KPI 지표명
     * @returns {number|null} 해당 지표값
     */
    getDailyValue(day, metric) {
        if (!day) return null;

        switch (metric) {
            case 'requests':
                return day.requests?.total ?? null;

            case 'tokens':
                return day.tokens?.total ?? null;

            case 'responseTime': {
                const totalMs = day.status?.responseTimeSumMs;
                const count = day.status?.requestCount;

                return totalMs != null && count > 0
                    ? totalMs / count / 1000
                    : null;
            }

            case 'successRate': {
                const total = day.requests?.total;
                const success = day.requests?.success;

                return total > 0 && success != null
                    ? success / total * 100
                    : null;
            }

            default:
                return null;
        }
    }

    /**
     * Usage KPI 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @param {Object|null} currentDay - 선택일 데이터
     * @param {Object|null} previousDay - 비교 기준일 데이터
     * @param {boolean} canCompare - 증감률 비교 가능 여부
     * @returns {void}
     */
    render(currentDays, currentDay, previousDay, canCompare) {
        const current = this.getMetrics(currentDays);

        const cards = this.section.querySelectorAll(
            '.sai-kpi-card'
        );

        for (const card of cards) {
            const metric = card.dataset.metric;

            if (!Object.hasOwn(current, metric)) continue;

            // 최근 7일 집계값
            const value = current[metric];

            // 선택일 하루와 비교 기준일의 값
            const todayValue = this.getDailyValue(
                currentDay,
                metric
            );

            const previousValue = this.getDailyValue(
                previousDay,
                metric
            );

            const isRate = metric === 'successRate';
            const isTime = metric === 'responseTime';

            // 1. KPI 대표값 표시
            const valueEl = card.querySelector(
                '.sai-kpi-card__value'
            );

            if (valueEl) {
                if (value === null) {
                    valueEl.textContent = '—';
                } else if (isRate) {
                    valueEl.textContent = `${value.toFixed(2)}%`;
                } else if (isTime) {
                    valueEl.textContent = `${value.toFixed(2)}s`;
                } else {
                    valueEl.textContent =
                        value.toLocaleString('ko-KR');
                }
            }

            // 2. 증감률 표시
            const changeEl = card.querySelector(
                '.sai-kpi-card__change'
            );

            if (changeEl) {
                changeEl.classList.remove(
                    'is-up',
                    'is-down',
                    'is-flat'
                );

                if (
                    !canCompare ||
                    todayValue === null ||
                    previousValue === null ||
                    (!isRate && previousValue === 0)
                ) {
                    changeEl.textContent = '—';
                } else {
                    // Success Rate는 %p, 나머지는 변화율 %
                    const change = isRate
                        ? todayValue - previousValue
                        : (todayValue - previousValue) /
                            previousValue * 100;

                    const rounded = Number(change.toFixed(2));

                    const sign = rounded > 0 ? '+' : '';
                    const unit = isRate ? '%p' : '%';

                    changeEl.textContent =
                        `${sign}${rounded}${unit}`;

                    changeEl.classList.add(
                        rounded > 0
                            ? 'is-up'
                            : rounded < 0
                                ? 'is-down'
                                : 'is-flat'
                    );
                }
            }

            // 3. 최근 7일 미니차트 데이터
            const values = currentDays.map(day =>
                this.getDailyValue(day, metric)
            );

            // 4. 공통 SaiMiniChart 호출
            const canvas = card.querySelector(
                '.sai-kpi-card__chart canvas'
            );

            if (canvas) {
                new SaiMiniChart(canvas).renderMini(values);
            }
        }
    }
}


/* *********************************
 * Analytics Usage Trend
 * ********************************* */

/**
 * Requests & Tokens Trend
 *
 * @description
 * - 선택일 포함 최근 7일 데이터 사용
 * - 날짜별 Requests / Tokens 추출
 * - 공통 SaiLineChart 호출
 */
class AnalyticsUsageTrend {
    /**
     * @param {HTMLElement} section - 차트 영역
     */
    constructor(section) {
        this.section = section;
    }

    /**
     * Requests & Tokens 차트 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {void}
     */
    render(currentDays) {
        const canvas = this.section.querySelector('canvas');

        if (!canvas) return;

        // X축 날짜 (MM-DD)
        const labels = currentDays.map(day =>
            day.date.slice(5)
        );

        // 날짜별 요청 수
        const requests = currentDays.map(day =>
            day.requests?.total ?? null
        );

        // 날짜별 토큰 수
        const tokens = currentDays.map(day =>
            day.tokens?.total ?? null
        );

        // 공통 이중 Y축 차트 실행
        new SaiLineChart(canvas).render(labels, [
            {
                label: 'Requests',
                data: requests,
                color: '#7C3AED'
            },
            {
                label: 'Tokens',
                data: tokens,
                color: '#3B82F6'
            }
        ]);
    }
}


/* *********************************
 * Analytics Usage by Model
 * ********************************* */

/**
 * Usage by Model 클래스
 *
 * @description
 * - 선택일 포함 최근 7일 모델별 요청 수 합산
 * - 모델별 요청 비율 계산
 * - 공통 SaiDoughnutChart 호출
 * - 도넛과 연동된 HTML 라벨 렌더링
 */
class AnalyticsUsageModel {
    /**
     * @param {HTMLElement} section - 도넛 차트 영역
     */
    constructor(section) {
        this.section = section;
    }

    /**
     * 모델별 사용량 데이터 가공
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {Array<Object>} 모델별 요청 수 및 비율
     */
    getModelData(currentDays) {
        // 모델별 요청 수 누적
        const requestsByModel = new Map();

        for (const day of currentDays) {
            for (
                const [modelId, usage]
                of Object.entries(day.models ?? {})
            ) {
                const previous =
                    requestsByModel.get(modelId) ?? 0;

                requestsByModel.set(
                    modelId,
                    previous + (usage.requests ?? 0)
                );
            }
        }

        // 전체 모델 요청 수 합계
        const totalRequests = [...requestsByModel.values()].reduce(
            (sum, value) => sum + value,
            0
        );

        // 모델별 색상
        const palette = [
            '#7C3AED',
            '#2563EB',
            '#EA580C',
            '#16A34A',
            '#DB2777',
            '#0891B2'
        ];

        // 도넛과 라벨에서 공통으로 사용할 데이터
        return [...requestsByModel.entries()].map(
            ([name, requests], index) => ({
                name,
                requests,

                percent: totalRequests > 0
                    ? requests / totalRequests * 100
                    : 0,

                color: palette[index % palette.length]
            })
        );
    }

    /**
     * 모델별 HTML 라벨 렌더링
     *
     * @param {Array<Object>} modelData - 모델별 집계 데이터
     * @returns {void}
     */
    renderLegend(modelData) {
        const legend = this.section.querySelector(
            '.js-usage-model-legend'
        );

        if (!legend) return;

        // 기존 목록 제거
        legend.replaceChildren();

        for (const model of modelData) {
            // 모델별 목록 아이템
            const item = document.createElement('li');
            item.className = 'sai-chart-legend__item';

            // 모델명 + 사용 비율 그룹
            const info = document.createElement('div');
            info.className = 'sai-chart-legend__info';

            // 색상 + 모델명
            const name = document.createElement('span');
            name.className = 'sai-chart-legend__name';

            // 색상
            const color = document.createElement('span');
            color.className = 'sai-chart-legend__color';
            color.style.backgroundColor = model.color;

            // 모델명
            const label = document.createElement('span');
            label.textContent = model.name;

            name.append(color, label);

            // 사용 비율
            const percent = document.createElement('strong');
            percent.className = 'sai-chart-legend__percent';
            percent.textContent = `${model.percent.toFixed(1)}%`;

            // 요청 수
            const requests = document.createElement('span');
            requests.className = 'sai-chart-legend__requests';

            requests.textContent =
                `${model.requests.toLocaleString('ko-KR')} requests`;

            // 모델명과 사용 비율 그룹화
            info.append(name, percent);

            // 최종 마크업 구성
            item.append(info, requests);
            legend.append(item);
        }
    }

    /**
     * Usage by Model 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {void}
     */
    render(currentDays) {
        const canvas = this.section.querySelector('canvas');

        if (!canvas) return;

        // 1. 선택 기간의 모델별 데이터 계산
        const modelData = this.getModelData(currentDays);

        // 2. 공통 도넛 차트에 전달할 데이터 추출
        const labels = modelData.map(model => model.name);
        const values = modelData.map(model => model.requests);
        const colors = modelData.map(model => model.color);

        // 3. 공통 도넛 차트 렌더링
        new SaiDoughnutChart(canvas).render(
            labels,
            values,
            colors
        );

        // 4. 동일한 데이터로 HTML 라벨 렌더링
        this.renderLegend(modelData);
    }
}


/* *********************************
 * Analytics Usage Request Types
 * ********************************* */

/**
 * 요청 유형별 사용량
 *
 * @description
 * - 최근 7일간 유형별 요청 수 집계
 * - 전체 요청 대비 유형별 비율 계산
 * - 공통 SaiProgress 클래스 재사용
 */
/* *********************************
 * Analytics Usage Request Types
 * ********************************* */

/**
 * 요청 유형별 사용량 클래스
 *
 * @description
 * - 최근 7일간 요청 유형별 사용량 집계
 * - 전체 요청 대비 유형별 비율 계산
 * - 요청 유형별 아이콘 및 색상 적용
 * - 마크업 복제 및 데이터 바인딩
 */
class AnalyticsUsageRequestTypes {
    /**
     * @param {HTMLElement} section - 요청 유형별 사용량 영역
     */
    constructor(section) {
        this.section = section;

        this.list = section.querySelector(
            '.js-request-type-list'
        );

        this.template = section.querySelector(
            '.js-request-type-item'
        );

        // 복제할 원본 마크업 제거
        this.template?.remove();

        // 요청 유형별 아이콘 및 색상
        this.typeConfig = {
            chat: {
                label: 'Chat',
                icon: 'ico_chat',
                color: 'purple',
                barColor: '#7C3AED'
            },
            image: {
                label: 'Image',
                icon: 'ico_img',
                color: 'orange',
                barColor: '#EA580C'
            },
            code: {
                label: 'Code',
                icon: 'ico_code',
                color: 'blue',
                barColor: '#2563EB'
            },
            document: {
                label: 'Document',
                icon: 'ico_document',
                color: 'pink',
                barColor: '#DB2777'
            },
            other: {
                label: 'Other',
                icon: 'ico_other',
                color: 'gray',
                barColor: '#64748B'
            }
        };
    }

    /**
     * 요청 유형별 사용량 집계
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {Array<Object>} 요청 유형별 집계 데이터
     */
    getRequestData(currentDays) {
        // 유형별 요청 수 초기화
        const requestsByType = {
            chat: 0,
            image: 0,
            code: 0,
            document: 0,
            other: 0
        };

        // 전체 요청 수
        let totalRequests = 0;

        // 최근 7일 데이터 순회
        for (const day of currentDays) {
            // 전체 요청 수 누적
            totalRequests += day.requests?.total ?? 0;

            // 유형별 요청 데이터
            const types = day.requests?.types ?? {};

            // 유형별 요청 수 누적
            for (const type of Object.keys(requestsByType)) {
                requestsByType[type] += types[type] ?? 0;
            }
        }

        // 요청 유형별 데이터 반환
        return Object.entries(requestsByType).map(
            ([type, count]) => ({
                type,
                count,
                percent: totalRequests > 0
                    ? count / totalRequests * 100
                    : 0
            })
        );
    }

    /**
     * 요청 유형별 사용량 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {void}
     */
    render(currentDays) {
        if (!this.list || !this.template) return;

        // 1. 요청 유형별 데이터 집계
        const requestData = this.getRequestData(currentDays);

        // 2. 기존 목록 제거
        this.list.querySelectorAll('.js-request-type-item')
            .forEach(item => item.remove());

        // 3. 요청 유형별 목록 생성
        requestData.forEach(request => {
            const item = this.template.cloneNode(true);

            // 요청 유형별 설정
            const config = this.typeConfig[request.type];

            // 요청 유형 속성
            item.dataset.type = request.type;

            // 요청 유형 이름
            item.querySelector('.js-request-name').textContent =
                config.label;

            // 요청 유형 아이콘
            item.querySelector('.js-request-icon').setAttribute(
                'href',
                `/sai/assets/images/svg_ico.svg#${config.icon}`
            );

            // 아이콘 색상
            item.querySelector('.sai-mark').classList.add(
                `sai-mark--${config.color}`
            );

            // 프로그레스 바 색상
            item.style.setProperty(
                '--request-color',
                config.barColor
            );

            // 요청 수
            item.querySelector('.js-request-count').textContent =
                request.count.toLocaleString('ko-KR');

            // 목록 추가
            this.list.append(item);

            // 공통 프로그레스 바 렌더링
            const progress = new SaiProgress(
                item,
                '.js-request-percent'
            );

            progress.render(request.percent);
        });
    }
}


/* *********************************
 * Analytics Usage Heatmap
 * ********************************* */

/**
 * Analytics 시간대별 요청 Heatmap
 *
 * @description
 * - 최근 7일 데이터 추출
 * - 날짜 및 시간대별 요청 수 가공
 * - 공통 SaiHeatmap 클래스 호출
 */
class AnalyticsUsageHeatmap {
    /**
     * @param {HTMLElement} section - Heatmap 섹션
     */
    constructor(section) {
        this.section = section;

        const element = section.querySelector('.sai-heatmap');

        this.heatmap = element
            ? new SaiHeatmap(element)
            : null;
    }

    /**
     * 시간대별 Heatmap 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {void}
     */
    render(currentDays) {
        if (!this.heatmap) return;

        // 00:00 ~ 23:00 시간 라벨 생성
        const columns = Array.from(
            { length: 24 },
            (_, index) => {
                return `${String(index).padStart(2, '0')}:00`;
            }
        );

        // 날짜별 시간대 데이터 가공
        const rows = currentDays.map(day => {
            return {
                label: day.date.slice(5),

                values: Array.from(
                    { length: 24 },
                    (_, index) =>
                        day.requests?.byHour?.[index] ?? 0
                )
            };
        });

        // 공통 Heatmap 렌더링
        this.heatmap.render(columns, rows);
    }
}


/* *********************************
 * Analytics Usage Top Projects
 * ********************************* */

/**
 * 프로젝트별 사용량 클래스
 *
 * @description
 * - 최근 7일 프로젝트별 사용량 집계
 * - 요청 수 기준 내림차순 정렬
 * - 상위 5개 프로젝트 추출
 * - 전체 프로젝트 비용 대비 비율 계산
 * - 마크업 복제 및 데이터 바인딩
 */
class AnalyticsUsageProjects {
    /**
     * @param {HTMLElement} section - 프로젝트 영역
     */
    constructor(section) {
        this.section = section;

        this.list = section.querySelector(
            '.js-usage-project-list'
        );

        this.template = section.querySelector(
            '.js-project-item'
        );

        // 복제할 원본 마크업 제거
        this.template?.remove();

        // 프로젝트별 아이콘 및 색상
        this.projectConfig = {
            marketing: {
                icon: 'ico_marketing',
                color: '#DB2777'
            },
            assistant: {
                icon: 'ico_assistant',
                color: '#7C3AED'
            },
            creative: {
                icon: 'ico_creative',
                color: '#EA580C'
            },
            insight: {
                icon: 'ico_insight',
                color: '#2563EB'
            },
            docs: {
                icon: 'ico_document',
                color: '#64748B'
            },
            support: {
                icon: 'ico_support',
                color: '#16A34A'
            },
            commerce: {
                icon: 'ico_commerce',
                color: '#CA8A04'
            },
            research: {
                icon: 'ico_research',
                color: '#7C3AED'
            },
            design: {
                icon: 'ico_design',
                color: '#DB2777'
            },
            translation: {
                icon: 'ico_translation',
                color: '#2563EB'
            },
            sales: {
                icon: 'ico_sales',
                color: '#DC2626'
            },
            mobile: {
                icon: 'ico_mobile',
                color: '#16A34A'
            }
        };
    }

    /**
     * 프로젝트별 사용량 집계
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {Map} 프로젝트별 집계 데이터
     */
    getProjectData(currentDays) {
        const projectMap = new Map();

        for (const day of currentDays) {
            for (
                const [projectId, usage]
                of Object.entries(day.projects ?? {})
            ) {
                // 프로젝트별 초기값 등록
                if (!projectMap.has(projectId)) {
                    projectMap.set(projectId, {
                        requests: 0,
                        tokens: 0,
                        cost: 0
                    });
                }

                // 기존 프로젝트 데이터 가져오기
                const project = projectMap.get(projectId);

                // 프로젝트별 사용량 누적
                project.requests += usage.requests ?? 0;
                project.tokens += usage.tokens ?? 0;
                project.cost += usage.cost ?? 0;
            }
        }

        return projectMap;
    }

    /**
     * 요청 수 기준 상위 5개 프로젝트 추출
     *
     * @param {Map} projectMap - 프로젝트별 집계 데이터
     * @returns {Array<Object>} 상위 프로젝트 데이터
     */
    getTopProjects(projectMap) {
        return [...projectMap.entries()]
            .map(([id, usage]) => ({
                id,
                requests: usage.requests,
                tokens: usage.tokens,
                cost: usage.cost
            }))
            .sort((a, b) => b.requests - a.requests)
            .slice(0, 5);
    }

    /**
     * Top Projects 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @returns {void}
     */
    render(currentDays) {
        if (!this.list || !this.template) return;

        // 1. 프로젝트별 데이터 집계
        const projectData = this.getProjectData(currentDays);

        // 2. 전체 프로젝트 사용 비용 합산
        const totalCost = [...projectData.values()].reduce(
            (sum, project) => sum + project.cost,
            0
        );

        // 3. 상위 5개 프로젝트 추출
        const topProjects = this.getTopProjects(projectData);

        // 4. 기존 프로젝트 목록 제거
        this.list.querySelectorAll('.js-project-item')
            .forEach(item => item.remove());

        // 5. 순위별 프로젝트 목록 생성
        topProjects.forEach((project, index) => {
            const item = this.template.cloneNode(true);

            // 순위
            item.querySelector('.js-project-rank').textContent =
                index + 1;

            // 프로젝트별 아이콘 및 컬러 정보
            const config = this.projectConfig[project.id] ?? {
                icon: 'ico_project',
                color: '#64748B'
            };

            // 프로젝트 아이콘 적용
            item.querySelector('.js-project-icon').setAttribute(
                'href',
                `/sai/assets/images/svg_ico.svg#${config.icon}`
            );

            // 프로젝트 컬러 적용
            item.style.setProperty(
                '--project-color',
                config.color
            );

            // 프로젝트 ID
            item.querySelector('.js-project-name').textContent =
                project.id;

            // 요청 수
            item.querySelector('.js-project-requests').textContent =
                project.requests.toLocaleString('ko-KR');

            // 토큰 수
            item.querySelector('.js-project-tokens').textContent =
                project.tokens.toLocaleString('ko-KR');

            // 비용
            item.querySelector('.js-project-cost').textContent =
                `$${project.cost.toFixed(2)}`;

            // 전체 프로젝트 비용 대비 개별 프로젝트 비용 비율
            const percent = totalCost > 0
                ? project.cost / totalCost * 100
                : 0;

            // 프로그레스 바
            const bar = item.querySelector(
                '.sai-progress__bar'
            );

            if (bar) {
                bar.style.setProperty(
                    '--progress',
                    `${percent}%`
                );
            }

            // 목록에 추가
            this.list.append(item);
        });
    }
}


/* *********************************
 * Analytics Usage Recent Activity
 * ********************************* */

/**
 * Recent Activity 클래스
 *
 * @description
 * - 선택 기간에 해당하는 API 로그 추출
 * - timestamp 기준 최신순 정렬
 * - 최근 활동 5개 추출
 * - 날짜 및 시간 표시 형식 변환
 * - 요청 유형별 아이콘 및 색상 적용
 * - HTTP 상태 코드 기준 성공 여부 표시
 */
class AnalyticsUsageActivity {
    /**
     * @param {HTMLElement} section - Recent Activity 영역
     */
    constructor(section) {
        this.section = section;

        this.list = section.querySelector(
            '.js-usage-activity-list'
        );

        this.template = section.querySelector(
            '.js-activity-item'
        );

        // 복제할 원본 마크업 제거
        this.template?.remove();

        // 요청 유형별 아이콘 및 색상
        this.typeConfig = {
            chat: {
                label: 'Chat',
                icon: 'ico_chat',
                color: 'purple'
            },
            image: {
                label: 'Image',
                icon: 'ico_img',
                color: 'orange'
            },
            code: {
                label: 'Code',
                icon: 'ico_code',
                color: 'blue'
            },
            document: {
                label: 'Document',
                icon: 'ico_document',
                color: 'pink'
            },
            other: {
                label: 'Other',
                icon: 'ico_overview',
                color: 'gray'
            }
        };
    }

    /**
     * 선택 기간 내 최신 활동 데이터 추출
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @param {Array<Object>} logs - 전체 API 로그
     * @returns {Array<Object>} 최신 활동 5개
     */
    getRecentActivity(currentDays, logs) {
        // 선택 기간의 날짜 목록 추출
        const dates = currentDays.map(day => day.date);

        return logs
            .filter(log => {
                // timestamp에서 날짜만 추출
                const date = log.timestamp.slice(0, 10);

                // 선택 기간에 해당하는 로그만 반환
                return dates.includes(date);
            })
            .sort((a, b) => {
                // 최신 활동 기준 내림차순 정렬
                return b.timestamp.localeCompare(a.timestamp);
            })
            .slice(0, 5);
    }

    /**
     * 날짜 및 시간 표시 형식 변환
     *
     * @param {string} timestamp - 로그 발생 시간
     * @returns {string} MM.DD HH:mm
     */
    formatDateTime(timestamp) {
        const date = timestamp
            .slice(5, 10)
            .replace('-', '.');

        const time = timestamp.slice(11, 16);

        return `${date} ${time}`;
    }

    /**
     * Recent Activity 렌더링
     *
     * @param {Array<Object>} currentDays - 최근 7일 데이터
     * @param {Array<Object>} logs - 전체 API 로그
     * @returns {void}
     */
    render(currentDays, logs = []) {
        if (!this.list || !this.template) return;

        // 1. 선택 기간 내 최신 활동 추출
        const activities = this.getRecentActivity(
            currentDays,
            logs
        );

        // 2. 기존 목록 제거 (타이틀 유지)
        this.list.querySelectorAll('.js-activity-item')
            .forEach(item => item.remove());

        // 3. 활동별 목록 생성
        activities.forEach(activity => {
            const item = this.template.cloneNode(true);

            // 요청 유형별 설정
            const config = this.typeConfig[activity.type]
                ?? this.typeConfig.other;

            // 날짜 및 시간
            item.querySelector('.js-activity-time').textContent =
                this.formatDateTime(activity.timestamp);

            // 사용자
            item.querySelector('.js-activity-user').textContent =
                activity.userId;

            // 요청 유형
            item.querySelector('.js-activity-type').textContent =
                config.label;

            // 요청 유형 아이콘
            item.querySelector('.js-activity-icon').setAttribute(
                'href',
                `/sai/assets/images/svg_ico.svg#${config.icon}`
            );

            // 아이콘 색상
            item.querySelector('.sai-mark').classList.add(
                `sai-mark--${config.color}`
            );

            // AI 모델
            item.querySelector('.js-activity-model').textContent =
                activity.modelId;

            // 요청 성공 여부
            const isSuccess =
                activity.status >= 200 &&
                activity.status < 300;

            const status = item.querySelector(
                '.js-activity-status'
            );

            // 상태 텍스트
            status.textContent = isSuccess
                ? 'Success'
                : 'Failed';

            // 상태 클래스
            status.classList.add(
                isSuccess ? 'is-success' : 'is-failed'
            );

            // 목록 추가
            this.list.append(item);
        });
    }
}


/* *********************************
 * Analytics Initialize
 * ********************************* */

/**
 * Analytics Usage 초기화
 *
 * @description
 * - 각 영역별 클래스 인스턴스 생성
 * - 동일한 컴포넌트의 복수 배치 지원
 * - 공통 캘린더를 한 번만 초기화
 * - 날짜 변경 시 모든 컴포넌트 갱신
 *
 * @returns {void}
 */
function initUsage() {
    // KPI 인스턴스
    const usageKpis = Array.from(
        document.querySelectorAll(
            '.sai-content-grid--kpi'
        ),
        section => new AnalyticsUsageKpi(section)
    );

    // 꺾은선 차트 인스턴스
    const usageTrends = Array.from(
        document.querySelectorAll(
            '.js-analytics-usage-trend'
        ),
        section => new AnalyticsUsageTrend(section)
    );

    // 도넛 차트 인스턴스
    const usageModels = Array.from(
        document.querySelectorAll(
            '.js-analytics-usage-model'
        ),
        section => new AnalyticsUsageModel(section)
    );

    // 요청 유형별 사용량 인스턴스
    const usageRequestTypes = Array.from(
        document.querySelectorAll(
            '.sai-progress-bar__graph'
        ),
        section => new AnalyticsUsageRequestTypes(section)
    );

    // Heatmap 인스턴스
    const usageHeatmaps = Array.from(
        document.querySelectorAll(
            '.js-analytics-usage-heatmap'
        ),
        section => new AnalyticsUsageHeatmap(section)
    );

    // Top Projects 인스턴스
    const usageProjects = Array.from(
        document.querySelectorAll(
            '.js-analytics-usage-projects'
        ),
        section => new AnalyticsUsageProjects(section)
    );

    // Recent Activity 인스턴스
    const usageActivities = Array.from(
        document.querySelectorAll(
            '.js-analytics-usage-activity'
        ),
        section => new AnalyticsUsageActivity(section)
    );

    // 표시할 영역이 없다면 초기화 중단
    if (
        !usageKpis.length &&
        !usageTrends.length &&
        !usageModels.length &&
        !usageRequestTypes.length &&
        !usageHeatmaps.length &&
        !usageProjects.length &&
        !usageActivities.length
    ) return;

    // 공통 캘린더 초기화
    initAnalyticsCalendar(({
        currentDays,
        currentDay,
        previousDay,
        canCompare,
        logs
    }) => {

        // KPI 렌더링
        usageKpis.forEach(kpi => {
            kpi.render(
                currentDays,
                currentDay,
                previousDay,
                canCompare
            );
        });

        // 이중축 꺾은선 차트 렌더링
        usageTrends.forEach(trend => {
            trend.render(currentDays);
        });

        // 모델별 도넛 차트 렌더링
        usageModels.forEach(model => {
            model.render(currentDays);
        });

        // 요청 유형별 프로그레스 바 렌더링
        usageRequestTypes.forEach(requestTypes => {
            requestTypes.render(currentDays);
        });

        // 시간대별 Heatmap 렌더링
        usageHeatmaps.forEach(heatmap => {
            heatmap.render(currentDays);
        });

        // Top Projects 렌더링
        usageProjects.forEach(projects => {
            projects.render(currentDays);
        });

        // Recent Activity 렌더링
        usageActivities.forEach(activity => {
            activity.render(currentDays, logs);
        });

    }).catch(console.error);
}


/* *********************************
 * DOM Ready
 * ********************************* */

document.addEventListener('DOMContentLoaded', () => {
    initUsage();
});