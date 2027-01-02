import { defineTexts } from "@/lib/texts";

export const calendarTexts = defineTexts({
  en: {
    title: "Working calendar",
    description:
      "Working days share the monthly goal. Changes apply from today on; past days keep their goals.",
    daysOfWeek: "Days of the week",
    /** With the numbers of the database: 1 is Monday and 7 is Sunday. */
    weekdays: {
      1: "Monday",
      2: "Tuesday",
      3: "Wednesday",
      4: "Thursday",
      5: "Friday",
      6: "Saturday",
      7: "Sunday",
    },
    saveWorkingDays: "Save the working days",
    workingDaysSaved: "Working days saved.",

    dates: "Days off and extra working days",
    addDate: "Add date",
    addDateTitle: "Add a date",
    addDateDescription: "A day off, or a day that the team works although it usually would not.",
    noDates: "No dates yet.",
    everyYear: (day: string) => `${day}, every year`,
    remove: "Remove",
    removeDate: (name: string, day: string) => `Remove ${name}, ${day}`,
    date: "Date",
    name: "Name",
    type: "Type",
    kinds: { day_off: "Day off", work_day: "Work day" },
    repeat: "Repeat every year",
    dateAdded: "Date added.",
  },
  "pt-BR": {
    title: "Calendário de trabalho",
    description:
      "Os dias úteis dividem a meta do mês. As mudanças valem a partir de hoje; os dias que passaram mantêm suas metas.",
    daysOfWeek: "Dias da semana",
    weekdays: {
      1: "Segunda-feira",
      2: "Terça-feira",
      3: "Quarta-feira",
      4: "Quinta-feira",
      5: "Sexta-feira",
      6: "Sábado",
      7: "Domingo",
    },
    saveWorkingDays: "Salvar os dias úteis",
    workingDaysSaved: "Dias úteis salvos.",

    dates: "Folgas e dias de trabalho extras",
    addDate: "Adicionar data",
    addDateTitle: "Adicionar uma data",
    addDateDescription:
      "Uma folga, ou um dia em que a equipe trabalha, mas normalmente não trabalharia.",
    noDates: "Nenhuma data ainda.",
    everyYear: (day) => `${day}, todos os anos`,
    remove: "Remover",
    removeDate: (name, day) => `Remover ${name}, ${day}`,
    date: "Data",
    name: "Nome",
    type: "Tipo",
    kinds: { day_off: "Folga", work_day: "Dia de trabalho" },
    repeat: "Repetir todos os anos",
    dateAdded: "Data adicionada.",
  },
});
